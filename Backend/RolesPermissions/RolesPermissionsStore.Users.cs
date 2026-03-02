using MySqlConnector;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Backend.RolesPermissions
{
    public partial class RolesPermissionsStore
    {
        public async Task<IReadOnlyList<RoleUserDto>> GetRoleUsersAsync(string roleId)
        {
            await using var connection = new MySqlConnection(_connectionString);
            await connection.OpenAsync();

            var users = new List<RoleUserDto>();
            const string sql = @"
SELECT id, nom, prenom, matricule, service_name, photo, status
FROM rbac_role_users
WHERE role_id = @roleId
ORDER BY nom, prenom;";

            await using var cmd = new MySqlCommand(sql, connection);
            cmd.Parameters.AddWithValue("@roleId", roleId);

            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                users.Add(new RoleUserDto
                {
                    Id = reader.GetString("id"),
                    Nom = reader.GetString("nom"),
                    Prenom = reader.GetString("prenom"),
                    Matricule = reader.GetString("matricule"),
                    Service = reader.GetString("service_name"),
                    Photo = IsDbNull(reader, "photo") ? null : reader.GetString("photo"),
                    Status = reader.GetString("status")
                });
            }

            return users;
        }

        public async Task<bool> RemoveUserFromRoleAsync(string roleId, string userId, string? updatedBy)
        {
            await using var connection = new MySqlConnection(_connectionString);
            await connection.OpenAsync();

            const string sql = @"DELETE FROM rbac_role_users WHERE role_id = @roleId AND id = @userId;";
            await using var cmd = new MySqlCommand(sql, connection);
            cmd.Parameters.AddWithValue("@roleId", roleId);
            cmd.Parameters.AddWithValue("@userId", userId);

            var affected = await cmd.ExecuteNonQueryAsync();
            if (affected > 0)
            {
                await TouchRoleAsync(connection, roleId, updatedBy);
                await AddHistoryAsync(connection, roleId, "users_removed", "Utilisateur retiré du rôle", "pi-user-minus", updatedBy);
                return true;
            }

            return false;
        }
    }
}
