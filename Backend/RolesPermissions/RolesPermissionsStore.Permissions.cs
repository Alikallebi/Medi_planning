using MySqlConnector;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Backend.RolesPermissions
{
    public partial class RolesPermissionsStore
    {
        public async Task<IReadOnlyList<PermissionCategory>> GetPermissionCategoriesAsync()
        {
            await using var connection = new MySqlConnection(_connectionString);
            await connection.OpenAsync();

            var categories = new Dictionary<string, PermissionCategory>(StringComparer.OrdinalIgnoreCase);

            const string sql = @"
SELECT
    c.id AS category_id,
    c.category_name,
    c.category_icon,
    p.id AS permission_id,
    p.permission_name,
    p.permission_description,
    p.default_level
FROM rbac_permission_categories c
LEFT JOIN rbac_permissions p ON p.category_id = c.id
ORDER BY c.display_order, p.display_order;";

            await using var cmd = new MySqlCommand(sql, connection);
            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                var categoryId = reader.GetString("category_id");
                if (!categories.TryGetValue(categoryId, out var category))
                {
                    category = new PermissionCategory
                    {
                        Id = categoryId,
                        Name = reader.GetString("category_name"),
                        Icon = reader.GetString("category_icon"),
                        Expanded = categoryId == "dashboard",
                        Permissions = []
                    };

                    categories[categoryId] = category;
                }

                if (!IsDbNull(reader, "permission_id"))
                {
                    category.Permissions.Add(new PermissionDefinition
                    {
                        Id = reader.GetString("permission_id"),
                        Name = reader.GetString("permission_name"),
                        Description = reader.GetString("permission_description"),
                        Level = reader.GetString("default_level")
                    });
                }
            }

            return categories.Values.ToList();
        }

        public async Task<bool> SetPermissionLevelAsync(string roleId, string permissionId, string level, string? updatedBy)
        {
            await using var connection = new MySqlConnection(_connectionString);
            await connection.OpenAsync();

            if (await IsSystemRoleAsync(connection, roleId))
            {
                return false;
            }

            if (string.Equals(level, "none", StringComparison.OrdinalIgnoreCase))
            {
                const string deleteSql = @"DELETE FROM rbac_role_permissions WHERE role_id = @roleId AND permission_id = @permissionId;";
                await using var deleteCmd = new MySqlCommand(deleteSql, connection);
                deleteCmd.Parameters.AddWithValue("@roleId", roleId);
                deleteCmd.Parameters.AddWithValue("@permissionId", permissionId);
                await deleteCmd.ExecuteNonQueryAsync();
            }
            else
            {
                const string upsertSql = @"
INSERT INTO rbac_role_permissions (role_id, permission_id, permission_level)
VALUES (@roleId, @permissionId, @level)
ON DUPLICATE KEY UPDATE permission_level = VALUES(permission_level);";

                await using var upsertCmd = new MySqlCommand(upsertSql, connection);
                upsertCmd.Parameters.AddWithValue("@roleId", roleId);
                upsertCmd.Parameters.AddWithValue("@permissionId", permissionId);
                upsertCmd.Parameters.AddWithValue("@level", level);
                await upsertCmd.ExecuteNonQueryAsync();
            }

            await TouchRoleAsync(connection, roleId, updatedBy);
            await AddHistoryAsync(connection, roleId, "modified", $"Permission {permissionId} définie à {level}", "pi-pencil", updatedBy);
            return true;
        }

        public async Task<bool> SetAllPermissionsAsync(string roleId, string level, string? updatedBy)
        {
            await using var connection = new MySqlConnection(_connectionString);
            await connection.OpenAsync();
            await using var tx = await connection.BeginTransactionAsync();

            if (await IsSystemRoleAsync(connection, roleId, tx))
            {
                return false;
            }

            const string deleteSql = "DELETE FROM rbac_role_permissions WHERE role_id = @roleId;";
            await using (var deleteCmd = new MySqlCommand(deleteSql, connection, tx))
            {
                deleteCmd.Parameters.AddWithValue("@roleId", roleId);
                await deleteCmd.ExecuteNonQueryAsync();
            }

            if (!string.Equals(level, "none", StringComparison.OrdinalIgnoreCase))
            {
                const string insertSql = @"
INSERT INTO rbac_role_permissions (role_id, permission_id, permission_level)
SELECT @roleId, id, @level FROM rbac_permissions;";

                await using var insertCmd = new MySqlCommand(insertSql, connection, tx);
                insertCmd.Parameters.AddWithValue("@roleId", roleId);
                insertCmd.Parameters.AddWithValue("@level", level);
                await insertCmd.ExecuteNonQueryAsync();
            }

            await TouchRoleAsync(connection, roleId, updatedBy, tx);
            await AddHistoryAsync(connection, roleId, "modified", $"Toutes les permissions définies à {level}", "pi-cog", updatedBy, tx);

            await tx.CommitAsync();
            return true;
        }
    }
}
