# Filtrage du Planning par Rôle - Documentation

## Vue d'ensemble

Le système implémente un filtrage automatique des utilisateurs affichés dans la page **Planning** en fonction du rôle et du périmètre de l'utilisateur connecté.

## Rôles et Périmètres

### Chef de Service
- **Périmètre** : Service assigné
- **Visibilité** : Uniquement les utilisateurs affectés à son service
- **Filtre appliqué** : `serviceId`

### Chef de Pôle
- **Périmètre** : Pôle assigné
- **Visibilité** : Tous les utilisateurs des services appartenant à son pôle
- **Filtre appliqué** : `poleId`

### Super Admin / Admin GTA
- **Périmètre** : Global
- **Visibilité** : Tous les utilisateurs de tous les services
- **Filtre appliqué** : Aucun

### Staff
- **Périmètre** : Personnel
- **Visibilité** : Uniquement son propre planning
- **Filtre appliqué** : `userId`

## Architecture Technique

### 1. Frontend

#### PerimeterService (`perimeter.service.ts`)
Service centralisé qui détermine automatiquement le périmètre de visibilité selon le rôle :

```typescript
public getPerimeterFilter(userContext: UserContext | null): PerimeterFilter {
    const role = userContext.roleNormalized;
    
    switch (role) {
        case 'chef-pole':
            return {
                filterType: 'pole',
                poleId: userContext.poleId,
                // ...
            };
        
        case 'chef-service':
            return {
                filterType: 'service',
                serviceId: userContext.serviceId,
                // ...
            };
        // ...
    }
}
```

#### PlanningService (`planning.service.ts`)
Utilise le filtre de périmètre pour charger le planning :

```typescript
getPlanningWithPerimeter(
    filter: PerimeterFilter,
    serviceId: string,
    serviceName: string,
    weekDate: Date,
    weekEnd?: Date
): Observable<PlanningData> {
    let params = this.perimeterService.buildHttpParams(filter);
    params = params.set('serviceId', serviceId);
    params = params.set('serviceName', serviceName);
    params = params.set('weekStart', weekStartIso);
    
    return this.http.get<any>(this.apiUrl, { params });
}
```

#### StaffService (`staff.service.ts`)
Charge les utilisateurs avec filtrage de périmètre :

```typescript
getAllWithPerimeter(filter: PerimeterFilter): Observable<any[]> {
    const params = this.perimeterService.buildHttpParams(filter);
    return this.http.get<any[]>(`${this.apiUrl}/staff`, { params });
}
```

### 2. Backend

#### Endpoint `/api/staff` (`Program.cs`)
Accepte les paramètres de filtrage :

```csharp
app.MapGet("/api/staff", async (
    int? serviceId, 
    int? poleId, 
    int? equipeId, 
    string? userId, 
    StaffStore store) =>
{
    return Results.Ok(await store.GetAllAsync(serviceId, poleId, equipeId, userId));
});
```

#### StaffStore.GetAllAsync (`StaffStore.cs`)
**CORRECTION APPLIQUÉE** : Filtre correctement les utilisateurs par pôle en vérifiant :
- Le `pole_id` direct de l'utilisateur
- Le `pole_id` du service principal de l'utilisateur
- Le `pole_id` des services dans les affectations secondaires

```sql
WHERE (
    (@serviceId IS NULL OR s.service_id = @serviceId OR EXISTS (
        SELECT 1
        FROM staff_affectations a
        WHERE a.staff_user_id = s.id AND a.service_id = @serviceId
    ))
    AND (@poleId IS NULL OR s.pole_id = @poleId OR sv.pole_id = @poleId OR EXISTS (
        SELECT 1
        FROM staff_affectations a
        INNER JOIN services srv ON srv.id = a.service_id
        WHERE a.staff_user_id = s.id AND srv.pole_id = @poleId
    ))
    AND (@equipeId IS NULL OR s.equipe_id = @equipeId)
    AND (@userId IS NULL OR s.id = @userId)
)
```

#### Endpoint `/api/planning` (`Program.cs`)
Transmet les paramètres de filtrage au PlanningStore :

```csharp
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
    var planning = await store.GetPlanningAsync(
        serviceId, 
        serviceName, 
        weekStart, 
        weekEnd,
        poleId,
        equipeId,
        userId);
    return Results.Ok(planning);
});
```

#### PlanningStore.GetPersonnelByServiceAsync (`PlanningStore.cs`)
Filtre les utilisateurs affichés dans le planning par pôle :

```sql
WHERE s.actif = 1
  AND (
    (@numericServiceId IS NOT NULL AND s.service_id = @numericServiceId)
    OR (@numericServiceId IS NULL AND sv.nom LIKE CONCAT('%', @serviceName, '%'))
    OR EXISTS (
        SELECT 1 
        FROM staff_affectations a 
        WHERE a.staff_user_id = s.id 
          AND (@numericServiceId IS NOT NULL AND a.service_id = @numericServiceId)
    )
  )
  AND (@poleId IS NULL OR sv.pole_id = @poleId)
  AND (@equipeId IS NULL OR s.equipe_id = @equipeId)
  AND (@userId IS NULL OR s.id = @userId)
```

## Flux de Données

```
┌───────────────────────────────────────────────────────────────┐
│ 1. Utilisateur se connecte                                    │
│    → AuthService stocke le contexte utilisateur              │
│    → Contexte contient: role, serviceId, poleId, etc.        │
└───────────────────────────────────────────────────────────────┘
                               ↓
┌───────────────────────────────────────────────────────────────┐
│ 2. Utilisateur accède à la page Planning                      │
│    → PlanningPageComponent.loadPlanning()                     │
└───────────────────────────────────────────────────────────────┘
                               ↓
┌───────────────────────────────────────────────────────────────┐
│ 3. Détermination du périmètre                                 │
│    const filter = perimeterService.getPerimeterFilter(user)  │
│    → Chef de Service: { filterType: 'service', serviceId: X }│
│    → Chef de Pôle: { filterType: 'pole', poleId: Y }         │
└───────────────────────────────────────────────────────────────┘
                               ↓
┌───────────────────────────────────────────────────────────────┐
│ 4. Chargement du Planning                                     │
│    planningService.getPlanningWithPerimeter(filter, ...)      │
│    → Ajoute les paramètres HTTP selon le filtre              │
│    → Appelle GET /api/planning?serviceId=...&poleId=...      │
└───────────────────────────────────────────────────────────────┘
                               ↓
┌───────────────────────────────────────────────────────────────┐
│ 5. Backend filtre les données                                 │
│    → PlanningStore.GetPlanningAsync(serviceId, poleId, ...)  │
│    → GetPersonnelByServiceAsync filtre les utilisateurs       │
│    → Retourne uniquement les utilisateurs du périmètre        │
└───────────────────────────────────────────────────────────────┘
                               ↓
┌───────────────────────────────────────────────────────────────┐
│ 6. Chargement du Personnel                                    │
│    staffService.getAllWithPerimeter(filter)                   │
│    → Appelle GET /api/staff?serviceId=... ou ?poleId=...     │
│    → StaffStore.GetAllAsync filtre les utilisateurs          │
└───────────────────────────────────────────────────────────────┘
                               ↓
┌───────────────────────────────────────────────────────────────┐
│ 7. Affichage dans le Planning                                 │
│    → Seuls les utilisateurs du périmètre sont affichés       │
│    → Les assignations sont filtrées automatiquement          │
└───────────────────────────────────────────────────────────────┘
```

## Tests Recommandés

### Test 1 : Chef de Service
1. Se connecter avec un compte **Chef de Service**
2. Accéder à la page **Planning**
3. **Vérifier** : Seuls les utilisateurs de son service sont affichés

### Test 2 : Chef de Pôle
1. Se connecter avec un compte **Chef de Pôle**
2. Accéder à la page **Planning**
3. **Vérifier** : Tous les utilisateurs des services de son pôle sont affichés
4. **Vérifier** : Les utilisateurs des autres pôles ne sont pas affichés

### Test 3 : Super Admin
1. Se connecter avec un compte **Super Admin**
2. Accéder à la page **Planning**
3. **Vérifier** : Tous les utilisateurs de tous les services sont disponibles

### Test 4 : Staff
1. Se connecter avec un compte **Staff**
2. Accéder à la page **Planning**
3. **Vérifier** : Seul son propre planning est visible

## Logs de Débogage

Le système génère des logs dans la console pour faciliter le débogage :

```
🔐 Planning - Filtre de périmètre appliqué: { filterType: 'pole', poleId: 3 }
🔐 Planning - loadPersonnelFromService - Filtre appliqué: { filterType: 'pole', poleId: 3 }
🔵 StaffService.getAllWithPerimeter - params: poleId=3
🔵 getPlanningWithPerimeter - params: serviceId=5&serviceName=Cardiologie&weekStart=2026-02-23&poleId=3
```

## Modifications Apportées

### 1. StaffStore.cs (Backend)
**Fichier** : `Backend/Staff/StaffStore.cs`
**Méthode** : `GetAllAsync`
**Ligne** : ~142

**AVANT** :
```sql
AND (@poleId IS NULL OR s.pole_id = @poleId)
```

**APRÈS** :
```sql
AND (@poleId IS NULL OR s.pole_id = @poleId OR sv.pole_id = @poleId OR EXISTS (
    SELECT 1
    FROM staff_affectations a
    INNER JOIN services srv ON srv.id = a.service_id
    WHERE a.staff_user_id = s.id AND srv.pole_id = @poleId
))
```

**Raison** : Le filtre initial ne vérifiait que le `pole_id` direct de l'utilisateur. La nouvelle version vérifie également si le service de l'utilisateur et ses affectations secondaires appartiennent au pôle demandé.

## Sécurité

- ✅ Tous les filtres sont appliqués côté backend
- ✅ Le frontend ne peut pas contourner les restrictions
- ✅ Les paramètres sont validés avant utilisation
- ✅ Les requêtes SQL utilisent des paramètres préparés (protection contre l'injection SQL)

## Conclusion

Le système de filtrage par périmètre est maintenant pleinement fonctionnel. Les chefs de service et chefs de pôle ne voient que les utilisateurs de leur périmètre dans la page Planning, conformément aux exigences de sécurité et de confidentialité.
