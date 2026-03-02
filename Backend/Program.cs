using Backend.Planning;
using Backend.Poste;
using Backend.RolesPermissions;
using Backend.Staff;
using Backend.Structure;
using Backend.Workflow;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);

// Configure JSON serialization options for case-insensitive property matching
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNameCaseInsensitive = true;
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
    // Allow reading enum values as strings (e.g., "ACTIF", "INACTIF", "SUSPENDU")
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false));
});

builder.Services.AddOpenApi();
builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontDev", policy =>
    {
        policy
            .WithOrigins("http://localhost:4200", "https://localhost:4200")
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

builder.Services.AddSingleton<StaffStore>();
builder.Services.AddSingleton<StructureStore>();
builder.Services.AddSingleton<RolesPermissionsStore>();
builder.Services.AddSingleton<PlanningStore>();
builder.Services.AddSingleton<PosteStore>();
builder.Services.AddScoped<WorkflowStore>();

// Ajout du DbContext pour les notifications persistantes
builder.Services.AddDbContext<WorkflowDbContext>(options =>
    options.UseSqlite("Data Source=workflow.db"));
// S'assurer que le package Microsoft.EntityFrameworkCore.Sqlite est bien installé

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.UseCors("FrontDev");

using (var scope = app.Services.CreateScope())
{
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("Startup");

    async Task TryInitAsync(string storeName, Func<Task> init)
    {
        try
        {
            await init();
            logger.LogInformation("{StoreName} initialized", storeName);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "{StoreName} initialization failed", storeName);
        }
    }

    var staffStore = scope.ServiceProvider.GetRequiredService<StaffStore>();
    var structureStore = scope.ServiceProvider.GetRequiredService<StructureStore>();
    var rolesPermissionsStore = scope.ServiceProvider.GetRequiredService<RolesPermissionsStore>();
    var planningStore = scope.ServiceProvider.GetRequiredService<PlanningStore>();
    var posteStore = scope.ServiceProvider.GetRequiredService<PosteStore>();

    await TryInitAsync(nameof(StaffStore), staffStore.InitializeAsync);
    await TryInitAsync(nameof(StructureStore), structureStore.InitializeAsync);
    await TryInitAsync(nameof(RolesPermissionsStore), rolesPermissionsStore.InitializeAsync);
    await TryInitAsync(nameof(PlanningStore), planningStore.InitializeAsync);
    await TryInitAsync(nameof(PosteStore), posteStore.InitializeAsync);
}

// ========== STRUCTURE ENDPOINTS ==========
// Poles
app.MapGet("/api/structure/poles", async (StructureStore store) => Results.Ok(await store.GetPolesAsync()));
app.MapPost("/api/structure/poles", async (Backend.Structure.Pole payload, StructureStore store) =>
{
    var created = await store.CreatePoleAsync(payload);
    return Results.Ok(created);
});
app.MapDelete("/api/structure/poles/{id:int}", async (int id, StructureStore store) =>
{
    var deleted = await store.DeletePoleAsync(id);
    return deleted ? Results.NoContent() : Results.NotFound();
});

// Services
app.MapGet("/api/services", async (StructureStore store) => Results.Ok(await store.GetServicesAsync()));
app.MapGet("/api/structure/services", async (StructureStore store) => Results.Ok(await store.GetServicesAsync()));
app.MapGet("/api/structure/services/{id:int}", async (int id, StructureStore store) =>
{
    var service = (await store.GetServicesAsync()).FirstOrDefault(s => s.Id == id);
    return service is null ? Results.NotFound() : Results.Ok(service);
});
app.MapPost("/api/structure/services", async (Backend.Structure.ServiceMedical payload, StructureStore store) =>
{
    var created = await store.CreateServiceAsync(payload);
    return created is null ? Results.BadRequest() : Results.Ok(created);
});
app.MapPut("/api/structure/services/{id:int}", async (int id, Backend.Structure.ServiceMedical payload, StructureStore store) =>
{
    var updated = await store.UpdateServiceAsync(id, payload);
    return updated is null ? Results.NotFound() : Results.Ok(updated);
});
app.MapDelete("/api/structure/services/{id:int}", async (int id, StructureStore store) =>
{
    var deleted = await store.DeleteServiceAsync(id);
    return deleted ? Results.NoContent() : Results.NotFound();
});

// Equipes
app.MapGet("/api/structure/equipes", async (StructureStore store) => Results.Ok(await store.GetEquipesAsync()));
app.MapPost("/api/structure/equipes", async (Backend.Structure.Equipe payload, StructureStore store) =>
{
    var created = await store.CreateEquipeAsync(payload);
    return created is null ? Results.BadRequest() : Results.Ok(created);
});
app.MapPut("/api/structure/equipes/{id:int}", async (int id, Backend.Structure.Equipe payload, StructureStore store) =>
{
    var updated = await store.UpdateEquipeAsync(id, payload);
    return updated is null ? Results.NotFound() : Results.Ok(updated);
});
app.MapDelete("/api/structure/equipes/{id:int}", async (int id, StructureStore store) =>
{
    var deleted = await store.DeleteEquipeAsync(id);
    return deleted ? Results.NoContent() : Results.NotFound();
});

// Utilisateurs
app.MapGet("/api/structure/utilisateurs", async (StructureStore store) => Results.Ok(await store.GetUtilisateursAsync()));

// Statistiques
app.MapGet("/api/structure/statistiques", async (StructureStore store) => Results.Ok(await store.GetStatistiquesAsync()));

// Tree
app.MapGet("/api/structure/tree", async (StructureStore store) => Results.Ok(await store.BuildTreeAsync()));

// ========== ROLES & PERMISSIONS ==========
// Roles
app.MapGet("/api/roles-permissions/roles", async (RolesPermissionsStore store) => Results.Ok(await store.GetRolesAsync()));
app.MapGet("/api/roles-permissions/roles/{roleId}", async (string roleId, RolesPermissionsStore store) =>
{
    var role = await store.GetRoleByIdAsync(roleId);
    return role is null ? Results.NotFound() : Results.Ok(role);
});
app.MapPost("/api/roles-permissions/roles", async (Backend.RolesPermissions.CreateRoleRequest payload, RolesPermissionsStore store) =>
{
    var created = await store.CreateRoleAsync(payload);
    return Results.Ok(created);
});
app.MapPut("/api/roles-permissions/roles/{roleId}", async (string roleId, Backend.RolesPermissions.UpdateRoleRequest payload, RolesPermissionsStore store) =>
{
    var updated = await store.UpdateRoleAsync(roleId, payload);
    return updated is null ? Results.NotFound() : Results.Ok(updated);
});
app.MapPost("/api/roles-permissions/roles/{roleId}/duplicate", async (string roleId, RolesPermissionsStore store) =>
{
    var duplicated = await store.DuplicateRoleAsync(roleId, "Admin GTA");
    return duplicated is null ? Results.NotFound() : Results.Ok(duplicated);
});
app.MapDelete("/api/roles-permissions/roles/{roleId}", async (string roleId, RolesPermissionsStore store) =>
{
    var (success, error) = await store.DeleteRoleAsync(roleId);
    return success ? Results.NoContent() : Results.BadRequest(new { error });
});

// Role Users & History
app.MapGet("/api/roles-permissions/roles/{roleId}/users", async (string roleId, RolesPermissionsStore store) => Results.Ok(await store.GetRoleUsersAsync(roleId)));
app.MapGet("/api/roles-permissions/roles/{roleId}/history", async (string roleId, RolesPermissionsStore store) => Results.Ok(await store.GetRoleHistoryAsync(roleId)));
app.MapDelete("/api/roles-permissions/roles/{roleId}/users/{userId}", async (string roleId, string userId, RolesPermissionsStore store) =>
{
    var success = await store.RemoveUserFromRoleAsync(roleId, userId, "Admin GTA");
    return success ? Results.NoContent() : Results.NotFound();
});

// Permissions
app.MapGet("/api/roles-permissions/permission-categories", async (RolesPermissionsStore store) => Results.Ok(await store.GetPermissionCategoriesAsync()));
app.MapPut("/api/roles-permissions/roles/{roleId}/permissions/{permissionId}", async (string roleId, string permissionId, Backend.RolesPermissions.SetPermissionLevelRequest request, RolesPermissionsStore store) =>
{
    var success = await store.SetPermissionLevelAsync(roleId, permissionId, request.Level, request.UpdatedBy ?? "Admin GTA");
    return success ? Results.NoContent() : Results.NotFound();
});
app.MapPut("/api/roles-permissions/roles/{roleId}/permissions", async (string roleId, Backend.RolesPermissions.SetAllPermissionsRequest request, RolesPermissionsStore store) =>
{
    var success = await store.SetAllPermissionsAsync(roleId, request.Level, request.UpdatedBy ?? "Admin GTA");
    return success ? Results.NoContent() : Results.NotFound();
});

// Export
app.MapGet("/api/roles-permissions/export", async (RolesPermissionsStore store) =>
{
    var result = await store.ExportRolesCsvAsync();
    return Results.Ok(result);
});

app.MapGet("/api/postes", async (PosteStore store) => Results.Ok(await store.GetAllAsync()));
app.MapGet("/api/postes/{id:int}", async (int id, PosteStore store) =>
{
    var poste = await store.GetByIdAsync(id);
    return poste is null ? Results.NotFound() : Results.Ok(poste);
});
app.MapPost("/api/postes", async (Backend.Poste.PosteItem payload, PosteStore store) => Results.Ok(await store.CreateAsync(payload)));
app.MapPut("/api/postes/{id:int}", async (int id, Backend.Poste.PosteItem payload, PosteStore store) =>
{
    var updated = await store.UpdateAsync(id, payload);
    return updated is null ? Results.NotFound() : Results.Ok(updated);
});
app.MapDelete("/api/postes/{id:int}", async (int id, PosteStore store) =>
{
    var deleted = await store.DeleteAsync(id);
    return deleted ? Results.NoContent() : Results.NotFound();
});

// User context endpoint
app.MapGet("/api/users/{userId:int}/context", async (int userId, StaffStore staffStore) =>
{
    try
    {
        var staff = await staffStore.GetByIdAsync(userId);
        if (staff == null)
        {
            return Results.NotFound(new { error = "User not found" });
        }
        
        if (staff is not IDictionary<string, object?> staffDict)
        {
            return Results.Problem("Invalid staff data format");
        }
        
        var nom = staffDict.TryGetValue("nom", out var nomVal) ? nomVal?.ToString() : "";
        var prenom = staffDict.TryGetValue("prenom", out var prenomVal) ? prenomVal?.ToString() : "";
        var serviceId = staffDict.TryGetValue("serviceId", out var svcVal) ? svcVal : null;
        var serviceNom = staffDict.TryGetValue("service_nom", out var svcNomVal) ? svcNomVal?.ToString() : null;
        var poleId = staffDict.TryGetValue("poleId", out var poleVal) ? poleVal : null;
        var poleNom = staffDict.TryGetValue("pole_nom", out var poleNomVal) ? poleNomVal?.ToString() : null;
        var equipeId = staffDict.TryGetValue("equipeId", out var eqVal) ? eqVal : null;
        var equipeNom = staffDict.TryGetValue("equipe_nom", out var eqNomVal) ? eqNomVal?.ToString() : null;
        var fonction = staffDict.TryGetValue("fonction", out var foncVal) ? foncVal?.ToString() : null;
        var role = staffDict.TryGetValue("role", out var roleVal) ? roleVal?.ToString() : "";
        
        return Results.Ok(new 
        {
            userId = userId,
            nom = nom,
            prenom = prenom,
            nomComplet = $"{prenom} {nom}",
            serviceId = serviceId,
            service_id = serviceId,
            service_nom = serviceNom,
            poleId = poleId,
            pole_id = poleId,
            pole_nom = poleNom,
            equipeId = equipeId,
            equipe_id = equipeId,
            equipe_nom = equipeNom,
            fonction = fonction,
            role = role
        });
    }
    catch (Exception ex)
    {
        return Results.Problem($"Error fetching user context: {ex.Message}");
    }
});

app.MapGet("/api/planning", async (
    string serviceId,
    string? serviceName,
    DateTime weekStart,
    DateTime? weekEnd,
    int? poleId,
    int? equipeId,
    string? userId,
    PlanningStore store,
    WorkflowStore workflowStore) =>
{
    // Vérifier si un workflow existe pour ce planning
    var workflow = await workflowStore.GetPlanningWorkflowAsync(serviceId, weekStart);
    
    // Si un workflow existe et qu'il n'est pas validé, ne pas retourner le planning
    if (workflow != null && workflow.Statut != WorkflowStatut.VALIDE)
    {
        return Results.Ok(new 
        { 
            id = "",
            serviceId = serviceId,
            serviceName = serviceName ?? serviceId,
            weekStart = weekStart,
            weekEnd = weekEnd ?? weekStart.AddDays(6),
            assignments = new List<object>(),
            personnel = new List<object>(),
            message = "Planning en attente de validation"
        });
    }
    
    var planning = await store.GetPlanningAsync(
        serviceId, 
        string.IsNullOrWhiteSpace(serviceName) ? serviceId : serviceName, 
        weekStart, 
        weekEnd,
        poleId,
        equipeId,
        userId);
    return Results.Ok(planning);
});

app.MapPost("/api/planning/assignments", async (SaveAssignmentRequest request, PlanningStore store) =>
{
    var saved = await store.SaveAssignmentAsync(
        request.ServiceId,
        string.IsNullOrWhiteSpace(request.ServiceName) ? request.ServiceId : request.ServiceName,
        request.WeekStart,
        request.WeekEnd,
        request.Assignment);

    return Results.Ok(saved);
});

app.MapDelete("/api/planning/assignments/{assignmentId}", async (
    string assignmentId,
    string? serviceId,
    DateTime? weekStart,
    PlanningStore store) =>
{
    if (string.IsNullOrWhiteSpace(serviceId) || !weekStart.HasValue)
    {
        return Results.BadRequest(new { message = "Query params 'serviceId' and 'weekStart' are required." });
    }

    var deleted = await store.DeleteAssignmentAsync(serviceId, weekStart.Value, assignmentId);
    return deleted ? Results.NoContent() : Results.NotFound();
});

app.MapPut("/api/planning/assignments", async (ReplaceAssignmentsRequest request, PlanningStore store) =>
{
    await store.ReplaceAssignmentsAsync(
        request.ServiceId,
        string.IsNullOrWhiteSpace(request.ServiceName) ? request.ServiceId : request.ServiceName,
        request.WeekStart,
        request.WeekEnd,
        request.Assignments);

    return Results.NoContent();
});

app.MapPost("/api/planning/validate", async (ValidatePlanningRequest request, PlanningStore store) =>
{
    if (request.Assignments is { Count: > 0 })
    {
        await store.ReplaceAssignmentsAsync(
            request.ServiceId,
            string.IsNullOrWhiteSpace(request.ServiceName) ? request.ServiceId : request.ServiceName,
            request.WeekStart,
            request.WeekEnd,
            request.Assignments);
    }

    var conflicts = await store.ValidatePlanningAsync(
        request.ServiceId,
        string.IsNullOrWhiteSpace(request.ServiceName) ? request.ServiceId : request.ServiceName,
        request.WeekStart,
        request.WeekEnd);
    return Results.Ok(new
    {
        valid = conflicts.Count == 0,
        conflicts
    });
});

app.MapGet("/api/planning/export", async (
    string serviceId,
    string? serviceName,
    DateTime weekStart,
    DateTime? weekEnd,
    string format,
    PlanningStore store) =>
{
    var normalizedServiceName = string.IsNullOrWhiteSpace(serviceName) ? serviceId : serviceName;
    var normalizedFormat = (format ?? string.Empty).Trim().ToLowerInvariant();

    return normalizedFormat switch
    {
        "csv" =>
            Results.Ok(await store.ExportCsvAsync(serviceId, normalizedServiceName, weekStart, weekEnd) is var csv
                ? new { fileName = csv.FileName, content = csv.Content, mimeType = "text/csv", isBase64 = false }
                : null),
        "excel" or "xls" =>
            Results.Ok(await store.ExportExcelAsync(serviceId, normalizedServiceName, weekStart, weekEnd) is var xls
                ? new { fileName = xls.FileName, content = xls.Content, mimeType = "application/vnd.ms-excel", isBase64 = false }
                : null),
        "pdf" =>
            Results.Ok(await store.ExportPdfAsync(serviceId, normalizedServiceName, weekStart, weekEnd) is var pdf
                ? new { fileName = pdf.FileName, content = Convert.ToBase64String(pdf.Content), mimeType = "application/pdf", isBase64 = true }
                : null),
        "html" =>
            Results.Ok(await store.ExportHtmlAsync(serviceId, normalizedServiceName, weekStart, weekEnd) is var html
                ? new { fileName = html.FileName, content = html.Content, mimeType = "text/html", isBase64 = false }
                : null),
        _ => Results.BadRequest(new { message = "Unsupported format. Use: pdf, html, excel, csv." })
    };
});

app.MapGet("/api/planning/overview", async (string? serviceId, DateTime? weekStart, PlanningStore store, WorkflowStore workflowStore) =>
{
    var overviews = await store.GetOverviewAsync(serviceId, weekStart);
    
    // Filtrer les plannings selon leur statut de validation dans le workflow
    var filteredOverviews = new List<object>();
    foreach (var overview in overviews)
    {
        // Essayer de récupérer le serviceId depuis l'overview (utiliser reflection ou cast)
        var overviewType = overview.GetType();
        var serviceIdProp = overviewType.GetProperty("ServiceId") ?? overviewType.GetProperty("serviceId");
        var weekStartProp = overviewType.GetProperty("WeekStart") ?? overviewType.GetProperty("weekStart");
        
        if (serviceIdProp != null && weekStartProp != null)
        {
            var svcId = serviceIdProp.GetValue(overview)?.ToString();
            var wkStart = weekStartProp.GetValue(overview);
            
            if (svcId != null && wkStart is DateTime startDate)
            {
                var workflow = await workflowStore.GetPlanningWorkflowAsync(svcId, startDate);
                
                // Ne garder que les plannings validés ou sans workflow (pour compatibilité)
                if (workflow == null || workflow.Statut == WorkflowStatut.VALIDE)
                {
                    filteredOverviews.Add(overview);
                }
            }
        }
        else
        {
            // Si impossible de détecter le serviceId/weekStart, garder l'overview par défaut
            filteredOverviews.Add(overview);
        }
    }
    
    return Results.Ok(filteredOverviews);
});

app.MapPost("/api/planning/versions", async (SavePlanningVersionRequest request, PlanningStore store) =>
    Results.Ok(await store.SaveVersionAsync(request)));

app.MapGet("/api/planning/versions", async (string serviceId, DateTime weekStart, DateTime? weekEnd, PlanningStore store) =>
    Results.Ok(await store.GetVersionsAsync(serviceId, weekStart, weekEnd)));

// Soumettre un planning au workflow de validation
app.MapPost("/api/planning/submit", async (JsonElement payload, PlanningStore planningStore, WorkflowStore workflowStore) =>
{
    try
    {
        var serviceId = payload.GetProperty("serviceId").GetString() ?? "";
        var serviceName = payload.GetProperty("serviceName").GetString() ?? "";
        var weekStartStr = payload.GetProperty("weekStart").GetString() ?? "";
        var weekStart = DateTime.Parse(weekStartStr);
        
        DateTime? weekEnd = null;
        if (payload.TryGetProperty("weekEnd", out var weekEndProp) && weekEndProp.ValueKind != JsonValueKind.Null)
        {
            var weekEndStr = weekEndProp.GetString();
            if (!string.IsNullOrEmpty(weekEndStr))
                weekEnd = DateTime.Parse(weekEndStr);
        }

        var createdBy = payload.GetProperty("createdBy").GetString() ?? "Chef de service";
        var createdById = payload.TryGetProperty("createdById", out var idProp) ? idProp.GetString() ?? "USER_001" : "USER_001";

        // Si des affectations sont fournies dans le payload, les sauvegarder d'abord
        if (payload.TryGetProperty("assignments", out var assignmentsProp) && assignmentsProp.ValueKind == JsonValueKind.Array)
        {
            var jsonOptions = new JsonSerializerOptions 
            { 
                PropertyNameCaseInsensitive = true 
            };
            var payloadAssignments = JsonSerializer.Deserialize<List<PlanningAssignment>>(assignmentsProp.GetRawText(), jsonOptions) ?? new List<PlanningAssignment>();
            if (payloadAssignments.Count > 0)
            {
                await planningStore.ReplaceAssignmentsAsync(serviceId, serviceName, weekStart, weekEnd, payloadAssignments);
            }
        }

        // Récupérer le planning existant (avec les affectations sauvegardées si fournies)
        var planning = await planningStore.GetPlanningAsync(serviceId, serviceName, weekStart, weekEnd);
        
        if (planning.Assignments.Count == 0)
        {
            return Results.BadRequest(new { success = false, message = "Le planning est vide. Ajoutez des affectations avant de soumettre." });
        }

        if (!string.IsNullOrEmpty(planning.WorkflowStatus) && planning.WorkflowStatus != "BROUILLON")
        {
            return Results.BadRequest(new { success = false, message = $"Ce planning a déjà été soumis (Statut: {planning.WorkflowStatus})." });
        }

        if (planning.Conflicts.Count > 0)
        {
            return Results.BadRequest(new { success = false, message = $"Le planning contient {planning.Conflicts.Count} conflit(s). Résolvez-les avant de soumettre." });
        }

        // Convertir les assignments en AssignmentItem pour le workflow
        var assignments = planning.Assignments.Select(a => new AssignmentItem
        {
            Id = a.Id,
            UserId = a.PersonnelId,
            UserName = a.PersonnelId, // TODO: Résoudre le nom depuis staff_users
            Title = a.PosteLabel ?? a.ShiftType,
            Start = planning.WeekStart.AddDays(a.Day),
            End = planning.WeekStart.AddDays(a.Day).AddHours(12),
            Color = a.ShiftType switch
            {
                "jour" => "#3b82f6",
                "nuit" => "#1e3a8a",
                "garde" => "#dc2626",
                "repos" => "#22c55e",
                "formation" => "#f59e0b",
                _ => "#6b7280"
            },
            PosteId = a.PosteId
        }).ToList();

        // Créer l'instance workflow
        var newPlanning = await workflowStore.SoumettreNouveauPlanningAsync(
            serviceId, 
            serviceName, 
            weekStart, 
            weekEnd, 
            assignments, 
            createdBy
        );

        // Lier le planning au workflow
        await planningStore.SubmitPlanningToWorkflowAsync(
            serviceId,
            serviceName,
            weekStart,
            weekEnd
        );

        return Results.Ok(new 
        { 
            success = true, 
            workflowId = newPlanning.Id,
            message = "Planning soumis avec succès. Les validateurs RH ont été notifiés.",
            planning = newPlanning
        });
    }
    catch (Exception ex)
    {
        return Results.BadRequest(new { success = false, message = $"Erreur lors de la soumission: {ex.Message}" });
    }
});

app.MapGet("/api/staff", async (int? serviceId, int? poleId, int? equipeId, string? userId, StaffStore store) =>
    Results.Ok(await store.GetAllAsync(serviceId, poleId, equipeId, userId)));
app.MapGet("/api/staff/{id:int}", async (int id, StaffStore store) =>
{
    var user = await store.GetByIdAsync(id);
    return user is null ? Results.NotFound() : Results.Ok(user);
});
app.MapPost("/api/staff", async (StaffUser payload, StaffStore store) => Results.Ok(await store.CreateAsync(payload)));
app.MapPut("/api/staff/{id:int}", async (int id, StaffUser payload, StaffStore store) =>
{
    var updated = await store.UpdateAsync(id, payload);
    return updated is null ? Results.NotFound() : Results.Ok(updated);
});
app.MapDelete("/api/staff/{id:int}", async (int id, StaffStore store) =>
{
    var deleted = await store.DeleteAsync(id);
    return deleted ? Results.NoContent() : Results.NotFound();
});
app.MapDelete("/api/staff/purge/backend-created", async (StaffStore store) =>
{
    var deleted = await store.DeleteBackendCreatedUsersAsync();
    return Results.Ok(new { deleted });
});
app.MapDelete("/api/staff/purge/all", async (StaffStore store) =>
{
    var deleted = await store.DeleteAllUsersAsync();
    return Results.Ok(new { deleted });
});

app.MapGet("/api/competences", async (StaffStore store) => Results.Ok(await store.GetCompetencesAsync()));
app.MapGet("/api/staff/{id:int}/planning", async (int id, StaffStore store) => Results.Ok(await store.GetUserPlanningAsync(id)));
app.MapGet("/api/staff/{id:int}/history", async (int id, StaffStore store) => Results.Ok(await store.GetUserHistoryAsync(id)));
app.MapGet("/api/staff/{id:int}/affectations", async (int id, StaffStore store) => Results.Ok(await store.GetUserAffectationsAsync(id)));
app.MapGet("/api/staff/{id:int}/roles", async (int id, StaffStore store) => Results.Ok(await store.GetUserRolesAsync(id)));
app.MapPost("/api/staff/{id:int}/affectations", async (int id, UserAffectationRequest payload, StaffStore store) =>
    Results.Ok(await store.AddUserAffectationAsync(id, payload)));
app.MapDelete("/api/staff/{id:int}/affectations/{affectationId:int}", async (int id, int affectationId, StaffStore store) =>
{
    var deleted = await store.DeleteUserAffectationAsync(id, affectationId);
    return deleted ? Results.NoContent() : Results.NotFound();
});

app.MapPost("/api/auth/login", async (LoginRequest payload, StaffStore store) =>
{
    var login = await store.LoginAsync(payload);
    return login is null ? Results.Unauthorized() : Results.Ok(login);
});
app.MapPost("/api/auth/register", async (JsonElement payload, StaffStore store) => Results.Ok(await store.RegisterAsync(payload)));
app.MapPost("/api/auth/reset-password", async (JsonElement payload, StaffStore store) =>
{
    var ok = await store.ResetPasswordAsync(payload);
    return ok ? Results.Ok(new { success = true }) : Results.BadRequest(new { success = false });
});

// ========== WORKFLOW ENDPOINTS ==========

// Récupérer la liste des plannings en attente de validation
app.MapGet("/api/workflow/plannings", async (WorkflowStore store, WorkflowStatut? statut, string? serviceId, int? etapeActuelle) =>
{
    var plannings = await store.GetPlanningsAsync(statut, serviceId, etapeActuelle).ToListAsync();
    return Results.Ok(plannings);
});

// Récupérer les détails d'un planning
app.MapGet("/api/workflow/plannings/{id:int}", async (int id, WorkflowStore store) =>
{
    var planning = await store.GetPlanningDetailAsync(id);
    return planning is null ? Results.NotFound(new { message = "Planning introuvable" }) : Results.Ok(planning);
});

// Vérifier le statut de validation pour un utilisateur
app.MapGet("/api/workflow/plannings/{id:int}/status", async (int id, string role, WorkflowStore store) =>
{
    var status = await store.GetValidationStatusAsync(id, role);
    return Results.Ok(status);
});

// Approuver un planning
app.MapPost("/api/workflow/plannings/{id:int}/approuver", async (int id, ApprobationDTO dto, WorkflowStore store) =>
{
    // TODO: Récupérer l'utilisateur depuis le token/session
    var validatorId = "V001";
    var validatorName = "Validateur Test";

    var result = await store.ApprouverAsync(id, dto, validatorId, validatorName);
    return result is null 
        ? Results.NotFound(new { message = "Planning introuvable" }) 
        : Results.Ok(new { success = true, planning = result });
});

// Rejeter un planning
app.MapPost("/api/workflow/plannings/{id:int}/rejeter", async (int id, RejetDTO dto, WorkflowStore store) =>
{
    // TODO: Récupérer l'utilisateur depuis le token/session
    var validatorId = "V001";
    var validatorName = "Validateur Test";

    var result = await store.RejeterAsync(id, dto, validatorId, validatorName);
    return result is null 
        ? Results.NotFound(new { message = "Planning introuvable" }) 
        : Results.Ok(new { success = true, planning = result });
});

// Demander une modification
app.MapPost("/api/workflow/plannings/{id:int}/demander-modification", async (int id, DemandeModificationDTO dto, WorkflowStore store) =>
{
    // TODO: Récupérer l'utilisateur depuis le token/session
    var validatorId = "V001";
    var validatorName = "Validateur Test";

    var result = await store.DemanderModificationAsync(id, dto, validatorId, validatorName);
    return result is null 
        ? Results.NotFound(new { message = "Planning introuvable" }) 
        : Results.Ok(new { success = true, planning = result });
});

// Soumettre un planning pour validation
app.MapPost("/api/workflow/plannings/{id:int}/soumettre", async (int id, JsonElement payload, WorkflowStore store) =>
{
    // TODO: Récupérer l'utilisateur depuis le token/session
    var submitterId = "SUBMITTER_001";
    var submitterName = "Chef Service Test";
    
    string? message = null;
    if (payload.TryGetProperty("message", out var messageProp) && messageProp.ValueKind != JsonValueKind.Null)
    {
        message = messageProp.GetString();
    }

    var result = await store.SoumettreExistingPlanningAsync(id, submitterId, submitterName, message);
    return result is null 
        ? Results.NotFound(new { message = "Planning introuvable" }) 
        : Results.Ok(result);
});

// Récupérer les statistiques du dashboard admin
app.MapGet("/api/workflow/dashboard", async (WorkflowStore store) =>
{
    var stats = await store.GetDashboardStatsAsync();
    return Results.Ok(stats);
});

// Récupérer uniquement les plannings validés (pour affichage public)
app.MapGet("/api/workflow/plannings/validated", async (WorkflowStore store) =>
{
    var plannings = await store.GetPlanningsAsync(WorkflowStatut.VALIDE).ToListAsync();
    return Results.Ok(plannings);
});

// Récupérer l'historique de validation
app.MapGet("/api/workflow/history", async (WorkflowStore store, int? planningId, int? etapeOrdre) =>
{
    var history = await store.GetHistoryAsync(planningId, etapeOrdre);
    return Results.Ok(history);
});

// Récupérer les commentaires d'un planning
app.MapGet("/api/workflow/comments/{planningId:int}", async (int planningId, WorkflowStore store) =>
{
    var comments = await store.GetCommentsAsync(planningId);
    return Results.Ok(comments);
});

// Ajouter un commentaire
app.MapPost("/api/workflow/comments/{planningId:int}", async (int planningId, JsonElement payload, WorkflowStore store) =>
{
    var message = payload.GetProperty("message").GetString() ?? "";
    var auteurNom = payload.GetProperty("auteurNom").GetString() ?? "Anonyme";
    var auteurRole = payload.GetProperty("auteurRole").GetString() ?? "utilisateur";
    
    int? etapeOrdre = null;
    if (payload.TryGetProperty("etapeOrdre", out var etapeProp))
    {
        etapeOrdre = etapeProp.GetInt32();
    }

    var comment = await store.AddCommentAsync(planningId, message, auteurNom, auteurRole, etapeOrdre);
    return Results.Ok(comment);
});

// Récupérer les étapes du workflow
app.MapGet("/api/workflow/etapes", async (WorkflowStore store) =>
{
    var etapes = await store.GetEtapesAsync();
    return Results.Ok(etapes);
});

// ========== NOTIFICATIONS ==========

// Récupérer les notifications d'un utilisateur
app.MapGet("/api/workflow/notifications", async (string userId, bool? unreadOnly, WorkflowStore store) =>
{
    var notifications = await store.GetNotificationsForUserAsync(userId, unreadOnly);
    return Results.Ok(notifications);
});

// Récupérer le nombre de notifications non lues
app.MapGet("/api/workflow/notifications/unread-count", async (string userId, WorkflowStore store) =>
{
    var count = await store.GetUnreadCountAsync(userId);
    return Results.Ok(new { count });
});

// Marquer une notification comme lue
app.MapPost("/api/workflow/notifications/{notificationId}/read", async (string notificationId, string userId, WorkflowStore store) =>
{
    var notification = await store.MarkNotificationAsReadAsync(notificationId, userId);
    return notification is null 
        ? Results.NotFound(new { message = "Notification introuvable" })
        : Results.Ok(notification);
});

// Marquer toutes les notifications comme lues
app.MapPost("/api/workflow/notifications/read-all", async (string userId, WorkflowStore store) =>
{
    await store.MarkAllAsReadAsync(userId);
    return Results.Ok(new { success = true });
});

// ========== SOUMISSION DE PLANNING ==========

// Soumettre un nouveau planning (créé par chef de service ou chef de pôle)
app.MapPost("/api/workflow/plannings/submit", async (JsonElement payload, WorkflowStore store) =>
{
    try
    {
        var serviceId = payload.GetProperty("serviceId").GetString() ?? "";
        var serviceName = payload.GetProperty("serviceName").GetString() ?? "";
        var weekStartStr = payload.GetProperty("weekStart").GetString() ?? "";
        var weekStart = DateTime.Parse(weekStartStr);
        
        DateTime? weekEnd = null;
        if (payload.TryGetProperty("weekEnd", out var weekEndProp) && weekEndProp.ValueKind != JsonValueKind.Null)
        {
            var weekEndStr = weekEndProp.GetString();
            if (!string.IsNullOrEmpty(weekEndStr))
                weekEnd = DateTime.Parse(weekEndStr);
        }

        var createdBy = payload.GetProperty("createdBy").GetString() ?? "Utilisateur inconnu";

        // Récupérer les assignments (facultatif)
        List<AssignmentItem>? assignments = null;
        if (payload.TryGetProperty("assignments", out var assignmentsProp) && assignmentsProp.ValueKind == JsonValueKind.Array)
        {
            assignments = new List<AssignmentItem>();
            foreach (var item in assignmentsProp.EnumerateArray())
            {
                assignments.Add(new AssignmentItem
                {
                    Id = item.TryGetProperty("id", out var idP) ? idP.GetString() ?? Guid.NewGuid().ToString() : Guid.NewGuid().ToString(),
                    UserId = item.GetProperty("userId").GetString() ?? "",
                    UserName = item.GetProperty("userName").GetString() ?? "",
                    Title = item.GetProperty("title").GetString() ?? "",
                    Start = DateTime.Parse(item.GetProperty("start").GetString() ?? ""),
                    End = DateTime.Parse(item.GetProperty("end").GetString() ?? ""),
                    Color = item.TryGetProperty("color", out var colorP) ? colorP.GetString() : null,
                    PosteId = item.TryGetProperty("posteId", out var posteP) ? posteP.GetString() : null
                });
            }
        }

        var newPlanning = await store.SoumettreNouveauPlanningAsync(serviceId, serviceName, weekStart, weekEnd, assignments, createdBy);
        return Results.Ok(new { success = true, planning = newPlanning, message = "Planning soumis avec succès. Les administrateurs ont été notifiés." });
    }
    catch (Exception ex)
    {
        return Results.BadRequest(new { success = false, message = $"Erreur lors de la soumission: {ex.Message}" });
    }
});

app.Run();
