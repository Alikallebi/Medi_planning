using MySqlConnector;

namespace Backend.Planning;

public sealed partial class PlanningStore
{
    private readonly string _connectionString;

    public PlanningStore(IConfiguration configuration)
    {
        _connectionString = configuration.GetConnectionString("ClinisysDb")
            ?? throw new InvalidOperationException("Connection string 'ClinisysDb' is missing.");
    }

    public async Task InitializeAsync()
    {
        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();

        const string ddl = @"
CREATE TABLE IF NOT EXISTS planning_weeks (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    service_id VARCHAR(120) NOT NULL,
    service_name VARCHAR(150) NOT NULL,
    week_start DATE NOT NULL,
    week_end DATE NOT NULL,
    workflow_status VARCHAR(50) NULL DEFAULT NULL,
    workflow_id INT NULL DEFAULT NULL,
    can_submit TINYINT(1) NOT NULL DEFAULT 1,
    submitted_by VARCHAR(120) NULL DEFAULT NULL,
    submitted_at DATETIME NULL DEFAULT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    UNIQUE KEY uk_planning_week (service_id, week_start)
);

CREATE TABLE IF NOT EXISTS planning_versions (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    version_id VARCHAR(80) NOT NULL,
    service_id VARCHAR(120) NOT NULL,
    service_name VARCHAR(150) NOT NULL,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    version_label VARCHAR(24) NOT NULL,
    author_name VARCHAR(120) NOT NULL,
    assignments_count INT NOT NULL,
    version_comment VARCHAR(300) NULL,
    created_at DATETIME NOT NULL,
    UNIQUE KEY uk_planning_version (version_id),
    INDEX ix_planning_versions_service_period (service_id, period_start)
);

CREATE TABLE IF NOT EXISTS planning_assignments (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    planning_week_id INT NOT NULL,
    assignment_id VARCHAR(150) NOT NULL,
    personnel_id VARCHAR(120) NOT NULL,
    day_index INT NOT NULL,
    shift_type VARCHAR(40) NOT NULL,
    poste_id VARCHAR(120) NULL,
    poste_label VARCHAR(200) NULL,
    start_time VARCHAR(10) NULL,
    end_time VARCHAR(10) NULL,
    note TEXT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    UNIQUE KEY uk_week_assignment (planning_week_id, assignment_id),
    CONSTRAINT fk_planning_assignments_week FOREIGN KEY (planning_week_id) REFERENCES planning_weeks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS planning (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    planning_id VARCHAR(180) NOT NULL,
    planning_week_id INT NOT NULL,
    service_id VARCHAR(120) NOT NULL,
    service_name VARCHAR(150) NOT NULL,
    week_start DATE NOT NULL,
    week_end DATE NOT NULL,
    assignment_id VARCHAR(150) NULL,
    personnel_id VARCHAR(120) NULL,
    day_index INT NULL,
    shift_type VARCHAR(40) NULL,
    poste_id VARCHAR(120) NULL,
    poste_label VARCHAR(200) NULL,
    start_time VARCHAR(10) NULL,
    end_time VARCHAR(10) NULL,
    note TEXT NULL,
    created_at DATETIME NULL,
    updated_at DATETIME NULL,
    INDEX ix_planning_service_week (service_id, week_start)
);

CREATE OR REPLACE VIEW planning_overview AS
SELECT
    CONCAT(w.service_id, '-', DATE_FORMAT(w.week_start, '%Y%m%d')) AS planning_id,
    w.id AS planning_week_id,
    w.service_id,
    w.service_name,
    w.week_start,
    w.week_end,
    a.id AS db_assignment_pk,
    a.assignment_id,
    a.personnel_id,
    a.day_index,
    a.shift_type,
    a.poste_id,
    a.poste_label,
    a.start_time,
    a.end_time,
    a.note,
    a.created_at,
    a.updated_at
FROM planning_weeks w
LEFT JOIN planning_assignments a ON a.planning_week_id = w.id;";

        await using var cmd = new MySqlCommand(ddl, connection);
        await cmd.ExecuteNonQueryAsync();
        await SyncPlanningTableAsync(connection);
        
        // Seed test planning data for Service Urgences (serviceId=1)
        await SeedTestPlanningDataAsync(connection);
    }

    public async Task<PlanningData> GetPlanningAsync(
        string serviceId, 
        string serviceName, 
        DateTime weekStart, 
        DateTime? weekEnd = null,
        int? poleId = null,
        int? equipeId = null,
        string? userId = null)
    {
        var (start, end) = NormalizePeriod(weekStart, weekEnd);

        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();

        var weekId = await EnsureWeekAsync(connection, serviceId, serviceName, start, end);
        
        // Try to get workflow info, but don't fail if columns don't exist yet
        WeekInfo? weekInfo = null;
        try
        {
            weekInfo = await GetWeekInfoAsync(serviceId, start);
        }
        catch (MySqlException ex) when (ex.Message.Contains("Unknown column"))
        {
            // Workflow columns don't exist yet - migration needed
            Console.WriteLine("âš ï¸  Workflow columns not found in database. Run migration script: Backend/scripts/add_workflow_columns_to_planning.sql");
        }
        
        var assignments = await GetAssignmentsAsync(connection, weekId);
        var personnel = await GetPersonnelByServiceAsync(connection, serviceId, poleId, equipeId, userId);
        var conflicts = DetectConflicts(assignments);

        return new PlanningData
        {
            Id = BuildPlanningId(serviceId, start),
            ServiceId = serviceId,
            ServiceName = serviceName,
            WeekStart = start,
            WeekEnd = end,
            WorkflowStatus = weekInfo?.WorkflowStatus,
            WorkflowId = null,
            CanSubmit = true,
            SubmittedBy = null,
            SubmittedAt = weekInfo?.WorkflowSubmittedAt,
            Assignments = assignments.ToList(),
            Personnel = personnel,
            Rules = DefaultRules(),
            Conflicts = conflicts.ToList(),
            History =
            [
                new PlanningHistoryEntry
                {
                    Id = $"init-{DateTime.UtcNow.Ticks}",
                    At = DateTime.UtcNow,
                    Author = "SystÃ¨me",
                    Action = "INIT",
                    Details = "Planning backend chargÃ©"
                }
            ]
        };
    }


    public async Task<PlanningAssignment> SaveAssignmentAsync(string serviceId, string serviceName, DateTime weekStart, DateTime? weekEnd, PlanningAssignment assignment)
    {
        var (start, end) = NormalizePeriod(weekStart, weekEnd);

        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();

        var weekId = await EnsureWeekAsync(connection, serviceId, serviceName, start, end);

        if (string.IsNullOrWhiteSpace(assignment.Id))
        {
            assignment.Id = $"{assignment.PersonnelId}-{assignment.Day}";
        }

        var now = DateTime.UtcNow;
        const string upsertSql = @"
INSERT INTO planning_assignments (planning_week_id, assignment_id, personnel_id, day_index, shift_type, poste_id, poste_label, start_time, end_time, note, created_at, updated_at)
VALUES (@weekId, @assignmentId, @personnelId, @dayIndex, @shiftType, @posteId, @posteLabel, @startTime, @endTime, @note, @createdAt, @updatedAt)
ON DUPLICATE KEY UPDATE
    personnel_id = VALUES(personnel_id),
    day_index = VALUES(day_index),
    shift_type = VALUES(shift_type),
    poste_id = VALUES(poste_id),
    poste_label = VALUES(poste_label),
    start_time = VALUES(start_time),
    end_time = VALUES(end_time),
    note = VALUES(note),
    updated_at = VALUES(updated_at);";

        await using var cmd = new MySqlCommand(upsertSql, connection);
        cmd.Parameters.AddWithValue("@weekId", weekId);
        cmd.Parameters.AddWithValue("@assignmentId", assignment.Id);
        cmd.Parameters.AddWithValue("@personnelId", assignment.PersonnelId);
        cmd.Parameters.AddWithValue("@dayIndex", assignment.Day);
        cmd.Parameters.AddWithValue("@shiftType", assignment.ShiftType);
        cmd.Parameters.AddWithValue("@posteId", (object?)assignment.PosteId ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@posteLabel", (object?)assignment.PosteLabel ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@startTime", (object?)assignment.StartTime ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@endTime", (object?)assignment.EndTime ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@note", (object?)assignment.Note ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@createdAt", assignment.CreatedAt ?? now);
        cmd.Parameters.AddWithValue("@updatedAt", now);
        await cmd.ExecuteNonQueryAsync();

        await SyncPlanningTableAsync(connection);

        assignment.CreatedAt ??= now;
        assignment.UpdatedAt = now;
        return assignment;
    }

    public async Task<bool> DeleteAssignmentAsync(string serviceId, DateTime weekStart, string assignmentId)
    {
        var start = NormalizeDate(weekStart);

        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();

        var weekId = await FindWeekIdAsync(connection, serviceId, start);
        if (string.IsNullOrEmpty(weekId))
        {
            return false;
        }

        const string sql = @"
DELETE FROM planning_assignments
WHERE planning_week_id = @weekId AND assignment_id = @assignmentId;";

        await using var cmd = new MySqlCommand(sql, connection);
        cmd.Parameters.AddWithValue("@weekId", weekId);
        cmd.Parameters.AddWithValue("@assignmentId", assignmentId);
        var deleted = await cmd.ExecuteNonQueryAsync() > 0;
        if (deleted)
        {
            await SyncPlanningTableAsync(connection);
        }

        return deleted;
    }

    public async Task ReplaceAssignmentsAsync(string serviceId, string serviceName, DateTime weekStart, DateTime? weekEnd, IReadOnlyList<PlanningAssignment> assignments)
    {
        var (start, end) = NormalizePeriod(weekStart, weekEnd);

        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();
        await using var tx = await connection.BeginTransactionAsync();

        var weekId = await EnsureWeekAsync(connection, serviceId, serviceName, start, end, tx);

        const string deleteSql = "DELETE FROM planning_assignments WHERE planning_week_id = @weekId;";
        await using (var deleteCmd = new MySqlCommand(deleteSql, connection, tx))
        {
            deleteCmd.Parameters.AddWithValue("@weekId", weekId);
            await deleteCmd.ExecuteNonQueryAsync();
        }

        var now = DateTime.UtcNow;
        const string insertSql = @"
INSERT INTO planning_assignments (planning_week_id, assignment_id, personnel_id, day_index, shift_type, poste_id, poste_label, start_time, end_time, note, created_at, updated_at)
VALUES (@weekId, @assignmentId, @personnelId, @dayIndex, @shiftType, @posteId, @posteLabel, @startTime, @endTime, @note, @createdAt, @updatedAt);";

        foreach (var assignment in assignments)
        {
            var assignmentId = string.IsNullOrWhiteSpace(assignment.Id)
                ? $"{assignment.PersonnelId}-{assignment.Day}"
                : assignment.Id;

            await using var cmd = new MySqlCommand(insertSql, connection, tx);
            cmd.Parameters.AddWithValue("@weekId", weekId);
            cmd.Parameters.AddWithValue("@assignmentId", assignmentId);
            cmd.Parameters.AddWithValue("@personnelId", assignment.PersonnelId);
            cmd.Parameters.AddWithValue("@dayIndex", assignment.Day);
            cmd.Parameters.AddWithValue("@shiftType", assignment.ShiftType);
            cmd.Parameters.AddWithValue("@posteId", (object?)assignment.PosteId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@posteLabel", (object?)assignment.PosteLabel ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@startTime", (object?)assignment.StartTime ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@endTime", (object?)assignment.EndTime ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@note", (object?)assignment.Note ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@createdAt", assignment.CreatedAt ?? now);
            cmd.Parameters.AddWithValue("@updatedAt", now);
            await cmd.ExecuteNonQueryAsync();
        }

        await SyncPlanningTableAsync(connection, tx);

        await tx.CommitAsync();
    }


    public async Task<IReadOnlyList<PlanningOverviewRow>> GetOverviewAsync(string? serviceId = null, DateTime? weekStart = null)
    {
        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();

        var sql = @"
SELECT planning_id, planning_week_id, service_id, service_name, week_start, week_end,
       db_assignment_pk, assignment_id, personnel_id, day_index, shift_type,
       poste_id, poste_label, start_time, end_time, note, created_at, updated_at
FROM planning_overview
WHERE (@serviceId IS NULL OR service_id = @serviceId)
  AND (@weekStart IS NULL OR week_start = @weekStart)
ORDER BY week_start DESC, service_id, day_index, personnel_id;";

        await using var cmd = new MySqlCommand(sql, connection);
        cmd.Parameters.AddWithValue("@serviceId", string.IsNullOrWhiteSpace(serviceId) ? DBNull.Value : serviceId);
        cmd.Parameters.AddWithValue("@weekStart", weekStart.HasValue ? weekStart.Value.Date : DBNull.Value);

        await using var reader = await cmd.ExecuteReaderAsync();
        var rows = new List<PlanningOverviewRow>();

        while (await reader.ReadAsync())
        {
            rows.Add(new PlanningOverviewRow
            {
                PlanningId = reader.GetString("planning_id"),
                PlanningWeekId = reader.GetInt32("planning_week_id"),
                ServiceId = reader.GetString("service_id"),
                ServiceName = reader.GetString("service_name"),
                WeekStart = reader.GetDateTime("week_start"),
                WeekEnd = reader.GetDateTime("week_end"),
                DbAssignmentPk = IsNull(reader, "db_assignment_pk") ? null : reader.GetInt32("db_assignment_pk"),
                AssignmentId = IsNull(reader, "assignment_id") ? null : reader.GetString("assignment_id"),
                PersonnelId = IsNull(reader, "personnel_id") ? null : reader.GetString("personnel_id"),
                DayIndex = IsNull(reader, "day_index") ? null : reader.GetInt32("day_index"),
                ShiftType = IsNull(reader, "shift_type") ? null : reader.GetString("shift_type"),
                PosteId = IsNull(reader, "poste_id") ? null : reader.GetString("poste_id"),
                PosteLabel = IsNull(reader, "poste_label") ? null : reader.GetString("poste_label"),
                StartTime = IsNull(reader, "start_time") ? null : reader.GetString("start_time"),
                EndTime = IsNull(reader, "end_time") ? null : reader.GetString("end_time"),
                Note = IsNull(reader, "note") ? null : reader.GetString("note"),
                CreatedAt = IsNull(reader, "created_at") ? null : reader.GetDateTime("created_at"),
                UpdatedAt = IsNull(reader, "updated_at") ? null : reader.GetDateTime("updated_at")
            });
        }

        return rows;
    }

    public async Task<(string DatabaseName, IReadOnlyList<string> Tables)> GetPlanningSchemaInfoAsync()
    {
        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();

        var databaseName = connection.Database;

        const string sql = @"
SELECT table_name
FROM information_schema.tables
WHERE table_schema = @databaseName
    AND (table_name = 'planning' OR table_name = 'planning_weeks' OR table_name = 'planning_assignments' OR table_name = 'planning_overview')
ORDER BY table_name;";

        await using var cmd = new MySqlCommand(sql, connection);
        cmd.Parameters.AddWithValue("@databaseName", databaseName);

        await using var reader = await cmd.ExecuteReaderAsync();
        var tables = new List<string>();
        while (await reader.ReadAsync())
        {
            tables.Add(reader.GetString("table_name"));
        }

        return (databaseName, tables);
    }

    public async Task<(string DatabaseName, IReadOnlyList<string> Tables)> GetAllSchemaTablesAsync()
    {
        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();

        var databaseName = connection.Database;

        const string sql = @"
SELECT table_name
FROM information_schema.tables
WHERE table_schema = @databaseName
ORDER BY table_name;";

        await using var cmd = new MySqlCommand(sql, connection);
        cmd.Parameters.AddWithValue("@databaseName", databaseName);

        await using var reader = await cmd.ExecuteReaderAsync();
        var tables = new List<string>();
        while (await reader.ReadAsync())
        {
            tables.Add(reader.GetString("table_name"));
        }

        return (databaseName, tables);
    }
}
