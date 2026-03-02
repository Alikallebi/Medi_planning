using MySqlConnector;

namespace Backend.Planning;

public sealed partial class PlanningStore
{
    private async Task<string> EnsureWeekAsync(
        MySqlConnection connection,
        string serviceId,
        string serviceName,
        DateTime weekStart,
        DateTime weekEnd,
        MySqlTransaction? tx = null)
    {
        var weekId = await FindWeekIdAsync(connection, serviceId, weekStart, weekEnd, tx);
        if (!string.IsNullOrEmpty(weekId))
        {
            return weekId;
        }

        weekId = Guid.NewGuid().ToString();
        const string insertSql = @"
INSERT INTO planning_weeks (id, service_id, service_name, week_start, week_end, created_at)
VALUES (@id, @serviceId, @serviceName, @weekStart, @weekEnd, @createdAt);";

        await using var cmd = new MySqlCommand(insertSql, connection, tx);
        cmd.Parameters.AddWithValue("@id", weekId);
        cmd.Parameters.AddWithValue("@serviceId", serviceId);
        cmd.Parameters.AddWithValue("@serviceName", serviceName);
        cmd.Parameters.AddWithValue("@weekStart", weekStart);
        cmd.Parameters.AddWithValue("@weekEnd", weekEnd);
        cmd.Parameters.AddWithValue("@createdAt", DateTime.UtcNow);
        await cmd.ExecuteNonQueryAsync();

        return weekId;
    }

    private static async Task<string> FindWeekIdAsync(
        MySqlConnection connection,
        string serviceId,
        DateTime weekStart,
        DateTime? weekEnd = null,
        MySqlTransaction? tx = null)
    {
        var sql = weekEnd.HasValue
            ? @"SELECT id FROM planning_weeks WHERE service_id = @serviceId AND week_start = @weekStart AND week_end = @weekEnd LIMIT 1;"
            : @"SELECT id FROM planning_weeks WHERE service_id = @serviceId AND week_start = @weekStart ORDER BY id DESC LIMIT 1;";

        await using var cmd = tx != null
            ? new MySqlCommand(sql, connection, tx)
            : new MySqlCommand(sql, connection);

        cmd.Parameters.AddWithValue("@serviceId", serviceId);
        cmd.Parameters.AddWithValue("@weekStart", weekStart);
        if (weekEnd.HasValue) cmd.Parameters.AddWithValue("@weekEnd", weekEnd.Value);

        var result = await cmd.ExecuteScalarAsync();
        return result?.ToString() ?? string.Empty;
    }

    private static async Task<IReadOnlyList<PlanningAssignment>> GetAssignmentsAsync(
        MySqlConnection connection,
        string weekId,
        MySqlTransaction? tx = null)
    {
        const string sql = @"
SELECT
    assignment_id,
    personnel_id,
    day_index,
    shift_type,
    poste_id,
    poste_label,
    start_time,
    end_time,
    note,
    created_at,
    updated_at
FROM planning_assignments
WHERE planning_week_id = @weekId
ORDER BY day_index, personnel_id;";

        await using var cmd = tx != null
            ? new MySqlCommand(sql, connection, tx)
            : new MySqlCommand(sql, connection);

        cmd.Parameters.AddWithValue("@weekId", weekId);

        await using var reader = await cmd.ExecuteReaderAsync();
        var assignments = new List<PlanningAssignment>();

        while (await reader.ReadAsync())
        {
            assignments.Add(new PlanningAssignment
            {
                Id = reader.GetString("assignment_id"),
                PersonnelId = reader.GetString("personnel_id"),
                Day = reader.GetInt32("day_index"),
                ShiftType = reader.GetString("shift_type"),
                PosteId = reader.IsDBNull(reader.GetOrdinal("poste_id")) ? null : reader.GetString("poste_id"),
                PosteLabel = reader.IsDBNull(reader.GetOrdinal("poste_label")) ? null : reader.GetString("poste_label"),
                StartTime = reader.IsDBNull(reader.GetOrdinal("start_time")) ? null : reader.GetString("start_time"),
                EndTime = reader.IsDBNull(reader.GetOrdinal("end_time")) ? null : reader.GetString("end_time"),
                Note = reader.IsDBNull(reader.GetOrdinal("note")) ? null : reader.GetString("note"),
                CreatedAt = reader.IsDBNull(reader.GetOrdinal("created_at")) ? null : reader.GetDateTime("created_at"),
                UpdatedAt = reader.IsDBNull(reader.GetOrdinal("updated_at")) ? null : reader.GetDateTime("updated_at")
            });
        }

        return assignments;
    }

    private static async Task<IReadOnlyList<PersonnelInfo>> GetPersonnelByServiceAsync(
        MySqlConnection connection,
        string serviceId,
        int? poleId = null,
        int? equipeId = null,
        string? userId = null,
        MySqlTransaction? tx = null)
    {
        const string sql = @"
SELECT
    id,
    nom,
    prenom,
    poste
FROM utilisateurs
WHERE service_id = @serviceId
ORDER BY nom, prenom;";

        await using var cmd = tx != null
            ? new MySqlCommand(sql, connection, tx)
            : new MySqlCommand(sql, connection);

        cmd.Parameters.AddWithValue("@serviceId", serviceId);

        await using var reader = await cmd.ExecuteReaderAsync();
        var personnel = new List<PersonnelInfo>();

        while (await reader.ReadAsync())
        {
            personnel.Add(new PersonnelInfo
            {
                Id = reader.GetString("id"),
                Nom = reader.GetString("nom"),
                Prenom = reader.GetString("prenom"),
                Poste = reader.IsDBNull(reader.GetOrdinal("poste")) ? "Personnel" : reader.GetString("poste")
            });
        }

        return personnel;
    }

    private static async Task SyncPlanningTableAsync(MySqlConnection connection, MySqlTransaction? tx = null)
    {
        const string syncSql = @"
INSERT INTO planning (planning_id, service_id, service_name, week_start, week_end, personnel_id, day_index, shift_type, poste_id, poste_label, start_time, end_time, note, created_at, updated_at)
SELECT
    CONCAT(pw.id, '-', pa.personnel_id, '-', pa.day_index) as planning_id,
    pw.service_id,
    pw.service_name,
    pw.week_start,
    pw.week_end,
    pa.personnel_id,
    pa.day_index,
    pa.shift_type,
    pa.poste_id,
    pa.poste_label,
    pa.start_time,
    pa.end_time,
    pa.note,
    pa.created_at,
    pa.updated_at
FROM planning_assignments pa
INNER JOIN planning_weeks pw ON pw.id = pa.planning_week_id
ON DUPLICATE KEY UPDATE
    service_name = VALUES(service_name),
    shift_type = VALUES(shift_type),
    poste_id = VALUES(poste_id),
    poste_label = VALUES(poste_label),
    start_time = VALUES(start_time),
    end_time = VALUES(end_time),
    note = VALUES(note),
    updated_at = VALUES(updated_at);";

        await using var cmd = tx != null
            ? new MySqlCommand(syncSql, connection, tx)
            : new MySqlCommand(syncSql, connection);
        await cmd.ExecuteNonQueryAsync();
    }

    private static async Task<IReadOnlyDictionary<string, string>> ResolvePersonnelNamesAsync(
        MySqlConnection connection,
        IEnumerable<PlanningAssignment> assignments)
    {
        var personnelIds = assignments
            .Select(a => a.PersonnelId)
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .Distinct()
            .ToList();

        if (personnelIds.Count == 0)
        {
            return new Dictionary<string, string>();
        }

        var parameterPlaceholders = string.Join(", ", personnelIds.Select((_, i) => $"@id{i}"));
        var sql = $@"
SELECT id, CONCAT(prenom, ' ', nom) as full_name
FROM utilisateurs
WHERE id IN ({parameterPlaceholders});";

        await using var cmd = new MySqlCommand(sql, connection);
        for (var i = 0; i < personnelIds.Count; i++)
        {
            cmd.Parameters.AddWithValue($"@id{i}", personnelIds[i]);
        }

        await using var reader = await cmd.ExecuteReaderAsync();
        var nameMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        while (await reader.ReadAsync())
        {
            var id = reader.GetString("id");
            var fullName = reader.GetString("full_name");
            nameMap[id] = fullName;
        }

        return nameMap;
    }

    private static async Task<string> EnsureWeekAsyncStatic(
        MySqlConnection connection,
        MySqlTransaction tx,
        string serviceId,
        string serviceName,
        DateTime weekStart,
        DateTime weekEnd)
    {
        var weekId = await FindWeekIdAsync(connection, serviceId, weekStart, weekEnd, tx);
        if (!string.IsNullOrEmpty(weekId))
        {
            return weekId;
        }

        weekId = Guid.NewGuid().ToString();
        const string insertSql = @"
INSERT INTO planning_weeks (id, service_id, service_name, week_start, week_end, created_at)
VALUES (@id, @serviceId, @serviceName, @weekStart, @weekEnd, @createdAt);";

        await using var cmd = new MySqlCommand(insertSql, connection, tx);
        cmd.Parameters.AddWithValue("@id", weekId);
        cmd.Parameters.AddWithValue("@serviceId", serviceId);
        cmd.Parameters.AddWithValue("@serviceName", serviceName);
        cmd.Parameters.AddWithValue("@weekStart", weekStart);
        cmd.Parameters.AddWithValue("@weekEnd", weekEnd);
        cmd.Parameters.AddWithValue("@createdAt", DateTime.UtcNow);
        await cmd.ExecuteNonQueryAsync();

        return weekId;
    }

    private static string BuildCellKey(string personnelId, int dayIndex)
        => $"{personnelId}|{dayIndex}";

    private static string BuildPropagatedAssignmentId(string sourceAssignmentId, DateTime targetWeekStart, int dayIndex)
        => $"{sourceAssignmentId}-propagated-{targetWeekStart:yyyyMMdd}-day{dayIndex}";
}
