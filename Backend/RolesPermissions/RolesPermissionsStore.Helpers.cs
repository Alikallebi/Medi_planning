using MySqlConnector;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Backend.RolesPermissions
{
    public partial class RolesPermissionsStore
    {
        private async Task SeedPermissionCatalogAsync(MySqlConnection connection)
        {
            const string countSql = "SELECT COUNT(*) FROM rbac_permission_categories;";
            await using (var countCmd = new MySqlCommand(countSql, connection))
            {
                var count = Convert.ToInt32(await countCmd.ExecuteScalarAsync());
                if (count > 0)
                {
                    return;
                }
            }

            var categories = new[]
            {
                ("dashboard", "Dashboard", "pi-home", 1),
                ("users", "Utilisateurs", "pi-users", 2),
                ("roles", "Rôles", "pi-shield", 3),
                ("services", "Services", "pi-building", 4),
                ("planning", "Plannings", "pi-calendar", 5),
                ("reports", "Rapports", "pi-chart-bar", 6),
                ("settings", "Paramètres", "pi-cog", 7)
            };

            const string insertCategorySql = @"
INSERT INTO rbac_permission_categories (id, category_name, category_icon, display_order)
VALUES (@id, @name, @icon, @displayOrder);";

            foreach (var category in categories)
            {
                await using var cmd = new MySqlCommand(insertCategorySql, connection);
                cmd.Parameters.AddWithValue("@id", category.Item1);
                cmd.Parameters.AddWithValue("@name", category.Item2);
                cmd.Parameters.AddWithValue("@icon", category.Item3);
                cmd.Parameters.AddWithValue("@displayOrder", category.Item4);
                await cmd.ExecuteNonQueryAsync();
            }

            var permissions = new (string Id, string CategoryId, string Name, string Description, string Level, int Order)[]
            {
                ("dashboard.view", "dashboard", "Voir le dashboard", "Accès à la page d'accueil", "read", 1),
                ("dashboard.stats", "dashboard", "Voir les statistiques", "Consulter les statistiques globales", "read", 2),
                ("dashboard.export", "dashboard", "Exporter les graphiques", "Exporter les données en PDF/Excel", "write", 3),
                ("dashboard.alerts", "dashboard", "Gérer les alertes", "Créer et modifier les alertes", "admin", 4),
                ("users.list", "users", "Voir la liste", "Consulter la liste des utilisateurs", "read", 1),
                ("users.view", "users", "Voir les détails", "Consulter les fiches utilisateurs", "read", 2),
                ("users.create", "users", "Créer un utilisateur", "Ajouter de nouveaux utilisateurs", "write", 3),
                ("users.edit", "users", "Modifier un utilisateur", "Modifier les informations", "write", 4),
                ("users.delete", "users", "Supprimer un utilisateur", "Supprimer des utilisateurs", "admin", 5),
                ("users.import", "users", "Importer/Exporter", "Import/export en masse", "admin", 6),
                ("users.affectations", "users", "Gérer les affectations", "Affecter aux services/équipes", "write", 7),
                ("roles.list", "roles", "Voir les rôles", "Consulter les rôles", "read", 1),
                ("roles.create", "roles", "Créer un rôle", "Créer des rôles personnalisés", "write", 2),
                ("roles.edit", "roles", "Modifier un rôle", "Modifier les permissions", "admin", 3),
                ("roles.delete", "roles", "Supprimer un rôle", "Supprimer des rôles", "admin", 4),
                ("roles.assign", "roles", "Attribuer des rôles", "Assigner des rôles aux utilisateurs", "write", 5),
                ("services.list", "services", "Voir les services", "Consulter la structure", "read", 1),
                ("services.create", "services", "Créer un service", "Ajouter des services", "write", 2),
                ("services.edit", "services", "Modifier un service", "Modifier la structure", "write", 3),
                ("services.delete", "services", "Supprimer un service", "Supprimer des services", "admin", 4),
                ("planning.view", "planning", "Voir les plannings", "Consulter les plannings", "read", 1),
                ("planning.create", "planning", "Créer un planning", "Créer de nouveaux plannings", "write", 2),
                ("planning.edit", "planning", "Modifier un planning", "Modifier les plannings", "write", 3),
                ("planning.validate", "planning", "Valider un planning", "Approuver les plannings", "validate", 4),
                ("planning.delete", "planning", "Supprimer un planning", "Supprimer des plannings", "admin", 5),
                ("planning.version", "planning", "Gérer les versions", "Versionning des plannings", "admin", 6),
                ("reports.view", "reports", "Consulter les rapports", "Voir les rapports", "read", 1),
                ("reports.create", "reports", "Créer des rapports", "Créer des rapports personnalisés", "write", 2),
                ("reports.export", "reports", "Exporter", "Exporter en PDF/Excel", "write", 3),
                ("settings.general", "settings", "Paramètres généraux", "Configuration générale", "admin", 1),
                ("settings.security", "settings", "Sécurité", "Paramètres de sécurité", "admin", 2),
                ("settings.notifications", "settings", "Notifications", "Configuration notifications", "admin", 3)
            };

            const string insertPermissionSql = @"
INSERT INTO rbac_permissions (id, category_id, permission_name, permission_description, default_level, display_order)
VALUES (@id, @categoryId, @name, @description, @level, @displayOrder);";

            foreach (var permission in permissions)
            {
                await using var cmd = new MySqlCommand(insertPermissionSql, connection);
                cmd.Parameters.AddWithValue("@id", permission.Id);
                cmd.Parameters.AddWithValue("@categoryId", permission.CategoryId);
                cmd.Parameters.AddWithValue("@name", permission.Name);
                cmd.Parameters.AddWithValue("@description", permission.Description);
                cmd.Parameters.AddWithValue("@level", permission.Level);
                cmd.Parameters.AddWithValue("@displayOrder", permission.Order);
                await cmd.ExecuteNonQueryAsync();
            }
        }

        private async Task SeedRolesAsync(MySqlConnection connection)
        {
            var now = DateTime.UtcNow;
            var roles = new (string Id, string Name, string Type, string Color, string Icon, string Description, string? ParentId)[]
            {
                ("1", "SUPER_ADMIN", "system", "#8b5cf6", "pi-crown", "Accès complet à toutes les fonctionnalités", null),
                ("2", "ADMIN", "system", "#2563eb", "pi-user-edit", "Administration complète sauf impersonnalisation", null),
                ("3", "CHEF", "system", "#10b981", "pi-sitemap", "Chef de service et gestion des plannings", null),
                ("4", "PRATICIEN", "system", "#3b82f6", "pi-heart", "Médecin praticien", null),
                ("5", "INFIRMIER", "system", "#06b6d4", "pi-user-plus", "Personnel infirmier", null),
                ("6", "CADRE", "system", "#8b5cf6", "pi-briefcase", "Cadre de santé", null),
                ("7", "STAFF", "system", "#64748b", "pi-user", "Personnel médical standard", null),
                ("8", "Chef de Pôle", "custom", "#10b981", "pi-sitemap", "Gestion du pôle et validation", null),
                ("9", "Validateur RH", "custom", "#f59e0b", "pi-verified", "Validation des aspects RH", null),
                ("10", "Superviseur internes", "custom", "#64748b", "pi-graduation-cap", "Suivi des internes et stagiaires", null),
                ("11", "Planificateur urgence", "custom", "#ef4444", "pi-calendar-plus", "Planification service urgence", null)
            };

            const string insertSql = @"
INSERT INTO rbac_roles
    (id, role_name, role_type, role_color, role_icon, role_description, updated_by, parent_role_id, is_active, created_at, updated_at)
VALUES
    (@id, @name, @type, @color, @icon, @description, 'Admin GTA', @parentRoleId, 1, @createdAt, @updatedAt);";

            const string existsSql = @"
SELECT COUNT(*)
FROM rbac_roles
WHERE id = @id OR LOWER(role_name) = LOWER(@name);";

            foreach (var role in roles)
            {
                await using (var existsCmd = new MySqlCommand(existsSql, connection))
                {
                    existsCmd.Parameters.AddWithValue("@id", role.Id);
                    existsCmd.Parameters.AddWithValue("@name", role.Name);
                    var exists = Convert.ToInt32(await existsCmd.ExecuteScalarAsync()) > 0;
                    if (exists)
                    {
                        continue;
                    }
                }

                await using var cmd = new MySqlCommand(insertSql, connection);
                cmd.Parameters.AddWithValue("@id", role.Id);
                cmd.Parameters.AddWithValue("@name", role.Name);
                cmd.Parameters.AddWithValue("@type", role.Type);
                cmd.Parameters.AddWithValue("@color", role.Color);
                cmd.Parameters.AddWithValue("@icon", role.Icon);
                cmd.Parameters.AddWithValue("@description", role.Description);
                cmd.Parameters.AddWithValue("@parentRoleId", (object?)role.ParentId ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@createdAt", now);
                cmd.Parameters.AddWithValue("@updatedAt", now);
                await cmd.ExecuteNonQueryAsync();
            }

            var rolePermissions = new (string RoleId, string PermissionId, string Level)[]
            {
                ("1", "dashboard.view", "admin"), ("1", "users.list", "admin"), ("1", "users.create", "admin"), ("1", "roles.edit", "admin"), ("1", "planning.create", "admin"),
                ("2", "dashboard.view", "admin"), ("2", "users.list", "admin"), ("2", "users.create", "admin"), ("2", "roles.edit", "write"),
                ("3", "dashboard.view", "read"), ("3", "users.list", "read"), ("3", "planning.create", "write"), ("3", "planning.validate", "validate"),
                ("4", "dashboard.view", "read"), ("4", "users.list", "read"), ("4", "planning.view", "read"),
                ("5", "dashboard.view", "read"), ("5", "planning.view", "read"),
                ("6", "users.list", "read"), ("6", "planning.create", "write"),
                ("7", "dashboard.view", "read"), ("7", "planning.view", "read"),
                ("8", "dashboard.view", "read"), ("8", "users.list", "read"), ("8", "planning.create", "write"), ("8", "planning.validate", "validate"),
                ("9", "users.list", "read"), ("9", "users.create", "validate"),
                ("10", "users.list", "read"), ("10", "planning.create", "read"),
                ("11", "planning.create", "write"), ("11", "planning.validate", "read")
            };

            const string insertPermissionSql = @"
INSERT INTO rbac_role_permissions (role_id, permission_id, permission_level)
VALUES (@roleId, @permissionId, @level)
ON DUPLICATE KEY UPDATE
    permission_level = VALUES(permission_level);";

            var existingRoleIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            const string rolesIdSql = "SELECT id FROM rbac_roles;";
            await using (var rolesCmd = new MySqlCommand(rolesIdSql, connection))
            await using (var rolesReader = await rolesCmd.ExecuteReaderAsync())
            {
                while (await rolesReader.ReadAsync())
                {
                    existingRoleIds.Add(rolesReader.GetString("id"));
                }
            }

            foreach (var entry in rolePermissions)
            {
                if (!existingRoleIds.Contains(entry.RoleId))
                {
                    continue;
                }

                await using var cmd = new MySqlCommand(insertPermissionSql, connection);
                cmd.Parameters.AddWithValue("@roleId", entry.RoleId);
                cmd.Parameters.AddWithValue("@permissionId", entry.PermissionId);
                cmd.Parameters.AddWithValue("@level", entry.Level);
                await cmd.ExecuteNonQueryAsync();
            }
        }

        private async Task SeedRoleUsersAsync(MySqlConnection connection)
        {
            const string countSql = "SELECT COUNT(*) FROM rbac_role_users;";
            await using (var countCmd = new MySqlCommand(countSql, connection))
            {
                var count = Convert.ToInt32(await countCmd.ExecuteScalarAsync());
                if (count > 0)
                {
                    return;
                }
            }

            var users = new (string Id, string RoleId, string Nom, string Prenom, string Matricule, string Service, string Status)[]
            {
                ("1", "5", "DUPONT", "Jean", "MED-001", "Cardiologie", "actif"),
                ("2", "5", "MARTIN", "Marie", "ADM-002", "Direction", "actif"),
                ("3", "5", "LEROY", "Pierre", "RAD-015", "Radiologie", "inactif")
            };

            const string insertSql = @"
INSERT INTO rbac_role_users (id, role_id, nom, prenom, matricule, service_name, photo, status)
VALUES (@id, @roleId, @nom, @prenom, @matricule, @serviceName, NULL, @status);";

            var existingRoleIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            const string rolesIdSql = "SELECT id FROM rbac_roles;";
            await using (var rolesCmd = new MySqlCommand(rolesIdSql, connection))
            await using (var rolesReader = await rolesCmd.ExecuteReaderAsync())
            {
                while (await rolesReader.ReadAsync())
                {
                    existingRoleIds.Add(rolesReader.GetString("id"));
                }
            }

            foreach (var user in users)
            {
                if (!existingRoleIds.Contains(user.RoleId))
                {
                    continue;
                }

                await using var cmd = new MySqlCommand(insertSql, connection);
                cmd.Parameters.AddWithValue("@id", user.Id);
                cmd.Parameters.AddWithValue("@roleId", user.RoleId);
                cmd.Parameters.AddWithValue("@nom", user.Nom);
                cmd.Parameters.AddWithValue("@prenom", user.Prenom);
                cmd.Parameters.AddWithValue("@matricule", user.Matricule);
                cmd.Parameters.AddWithValue("@serviceName", user.Service);
                cmd.Parameters.AddWithValue("@status", user.Status);
                await cmd.ExecuteNonQueryAsync();
            }
        }

        private async Task SeedHistoryAsync(MySqlConnection connection)
        {
            const string countSql = "SELECT COUNT(*) FROM rbac_role_history;";
            await using (var countCmd = new MySqlCommand(countSql, connection))
            {
                var count = Convert.ToInt32(await countCmd.ExecuteScalarAsync());
                if (count > 0)
                {
                    return;
                }
            }

            var now = DateTime.UtcNow;
            var rows = new (string Id, string RoleId, string Type, string Description, string Icon, string By, DateTime Date)[]
            {
                (Guid.NewGuid().ToString("N"), "5", "modified", "Permission modifiée - \"Créer planning\" activée", "pi-pencil", "Admin GTA", now),
                (Guid.NewGuid().ToString("N"), "5", "users_added", "2 utilisateurs ajoutés (Martin, Petit)", "pi-users", "Admin GTA", now.AddDays(-1)),
                (Guid.NewGuid().ToString("N"), "5", "duplicated", "Rôle dupliqué vers \"Validateur RH\"", "pi-copy", "Super Admin", now.AddDays(-2)),
                (Guid.NewGuid().ToString("N"), "5", "created", "Rôle créé", "pi-plus", "Super Admin", now.AddDays(-10))
            };

            const string insertSql = @"
INSERT INTO rbac_role_history (id, role_id, event_type, event_description, event_icon, event_by, event_date)
VALUES (@id, @roleId, @type, @description, @icon, @by, @date);";

            var existingRoleIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            const string rolesIdSql = "SELECT id FROM rbac_roles;";
            await using (var rolesCmd = new MySqlCommand(rolesIdSql, connection))
            await using (var rolesReader = await rolesCmd.ExecuteReaderAsync())
            {
                while (await rolesReader.ReadAsync())
                {
                    existingRoleIds.Add(rolesReader.GetString("id"));
                }
            }

            foreach (var row in rows)
            {
                if (!existingRoleIds.Contains(row.RoleId))
                {
                    continue;
                }

                await using var cmd = new MySqlCommand(insertSql, connection);
                cmd.Parameters.AddWithValue("@id", row.Id);
                cmd.Parameters.AddWithValue("@roleId", row.RoleId);
                cmd.Parameters.AddWithValue("@type", row.Type);
                cmd.Parameters.AddWithValue("@description", row.Description);
                cmd.Parameters.AddWithValue("@icon", row.Icon);
                cmd.Parameters.AddWithValue("@by", row.By);
                cmd.Parameters.AddWithValue("@date", row.Date);
                await cmd.ExecuteNonQueryAsync();
            }
        }

        private async Task<bool> IsSystemRoleAsync(MySqlConnection connection, string roleId, MySqlTransaction? tx = null)
        {
            const string sql = "SELECT role_type FROM rbac_roles WHERE id = @id LIMIT 1;";
            await using var cmd = tx is null ? new MySqlCommand(sql, connection) : new MySqlCommand(sql, connection, tx);
            cmd.Parameters.AddWithValue("@id", roleId);
            var value = await cmd.ExecuteScalarAsync();
            return value is string roleType && string.Equals(roleType, "system", StringComparison.OrdinalIgnoreCase);
        }

        private static async Task<int> GetUsersCountAsync(MySqlConnection connection, string roleId)
        {
            const string sql = "SELECT COUNT(*) FROM rbac_role_users WHERE role_id = @roleId;";
            await using var cmd = new MySqlCommand(sql, connection);
            cmd.Parameters.AddWithValue("@roleId", roleId);
            return Convert.ToInt32(await cmd.ExecuteScalarAsync());
        }

        private static async Task TouchRoleAsync(MySqlConnection connection, string roleId, string? updatedBy, MySqlTransaction? tx = null)
        {
            const string sql = @"
UPDATE rbac_roles
SET updated_at = @updatedAt, updated_by = @updatedBy
WHERE id = @id;";

            await using var cmd = tx is null ? new MySqlCommand(sql, connection) : new MySqlCommand(sql, connection, tx);
            cmd.Parameters.AddWithValue("@updatedAt", DateTime.UtcNow);
            cmd.Parameters.AddWithValue("@updatedBy", string.IsNullOrWhiteSpace(updatedBy) ? "Admin GTA" : updatedBy);
            cmd.Parameters.AddWithValue("@id", roleId);
            await cmd.ExecuteNonQueryAsync();
        }

        private static bool IsDbNull(MySqlDataReader reader, string name)
        {
            return reader.IsDBNull(reader.GetOrdinal(name));
        }
    }
}
