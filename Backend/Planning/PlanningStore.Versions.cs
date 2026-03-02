using MySqlConnector;

namespace Backend.Planning;

public sealed partial class PlanningStore
{
    public async Task<(string VersionId, string FileName)> SaveVersionAsync(
        string serviceId,
        string serviceName,
        DateTime weekStart,
        DateTime? weekEnd,
        string comment)
    {
        var normalizedServiceName = string.IsNullOrWhiteSpace(serviceName) ? serviceId : serviceName;
        var (start, end) = NormalizePeriod(weekStart, weekEnd);

        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();
        await using var tx = await connection.BeginTransactionAsync();

        var weekId = await EnsureWeekAsync(connection, serviceId, normalizedServiceName, start, end, tx);
        var assignments = await GetAssignmentsAsync(connection, weekId, tx);

        var assignmentsJson = System.Text.Json.JsonSerializer.Serialize(assignments, new System.Text.Json.JsonSerializerOptions
        {
            WriteIndented = false,
            PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase
        });

        var versionId = Guid.NewGuid().ToString();
        var fileName = $"planning-{serviceId}-{start:yyyyMMdd}-v{versionId[..8]}.json";

        const string insertSql = @"
INSERT INTO planning_versions (version_id, planning_week_id, version_data, comment, file_name, created_at)
VALUES (@versionId, @weekId, @data, @comment, @fileName, @createdAt);";

        await using var cmd = new MySqlCommand(insertSql, connection, tx);
        cmd.Parameters.AddWithValue("@versionId", versionId);
        cmd.Parameters.AddWithValue("@weekId", weekId);
        cmd.Parameters.AddWithValue("@data", assignmentsJson);
        cmd.Parameters.AddWithValue("@comment", comment ?? string.Empty);
        cmd.Parameters.AddWithValue("@fileName", fileName);
        cmd.Parameters.AddWithValue("@createdAt", DateTime.UtcNow);
        await cmd.ExecuteNonQueryAsync();

        await tx.CommitAsync();
        return (versionId, fileName);
    }

    /// <summary>Overload accepting a request object (called from Program.cs)</summary>
    public Task<(string VersionId, string FileName)> SaveVersionAsync(SavePlanningVersionRequest request)
        => SaveVersionAsync(
            request.ServiceId,
            request.ServiceName ?? request.ServiceId,
            request.WeekStart,
            request.WeekEnd,
            request.Comment ?? string.Empty);

    public async Task<IReadOnlyList<PlanningVersion>> GetVersionsAsync(string serviceId, DateTime weekStart, DateTime? weekEnd = null)
    {
        var (start, end) = NormalizePeriod(weekStart, weekEnd);

        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();

        const string sql = @"
SELECT
    pv.version_id,
    pv.file_name,
    pv.comment,
    pv.created_at
FROM planning_versions pv
INNER JOIN planning_weeks pw ON pw.id = pv.planning_week_id
WHERE pw.service_id = @serviceId
  AND pw.week_start = @start
  AND pw.week_end = @end
ORDER BY pv.created_at DESC;";

        await using var cmd = new MySqlCommand(sql, connection);
        cmd.Parameters.AddWithValue("@serviceId", serviceId);
        cmd.Parameters.AddWithValue("@start", start);
        cmd.Parameters.AddWithValue("@end", end);

        await using var reader = await cmd.ExecuteReaderAsync();
        var versions = new List<PlanningVersion>();

        while (await reader.ReadAsync())
        {
            versions.Add(new PlanningVersion
            {
                VersionId = reader.GetString("version_id"),
                FileName = reader.GetString("file_name"),
                Comment = reader.IsDBNull(reader.GetOrdinal("comment")) ? string.Empty : reader.GetString("comment"),
                CreatedAt = reader.GetDateTime("created_at")
            });
        }

        return versions;
    }

    public async Task<int> GetVersionCountAsync(string serviceId, DateTime weekStart, DateTime? weekEnd = null)
    {
        var (start, end) = NormalizePeriod(weekStart, weekEnd);

        await using var connection = new MySqlConnection(_connectionString);
        await connection.OpenAsync();

        const string sql = @"
SELECT COUNT(*) as count
FROM planning_versions pv
INNER JOIN planning_weeks pw ON pw.id = pv.planning_week_id
WHERE pw.service_id = @serviceId
  AND pw.week_start = @start
  AND pw.week_end = @end;";

        await using var cmd = new MySqlCommand(sql, connection);
        cmd.Parameters.AddWithValue("@serviceId", serviceId);
        cmd.Parameters.AddWithValue("@start", start);
        cmd.Parameters.AddWithValue("@end", end);

        var result = await cmd.ExecuteScalarAsync();
        return Convert.ToInt32(result ?? 0);
    }
}
