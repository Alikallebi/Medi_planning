# Guide ServiceContext (MediPlan)

## 1) Ajouter un nouveau service

1. Ouvrir `src/app/demo/service/current-service.service.ts`.
2. Ajouter une entrée dans `allServices` :

```ts
{ id: 'dermatologie', name: 'Dermatologie', staffCount: 11, icon: 'pi pi-sun', status: 'active', isFavorite: false }
```

3. Vérifier que `id` est unique.
4. Le service apparaît automatiquement dans le dropdown du topbar.

## 2) Personnaliser les données par service

Le dashboard charge un snapshot via `loadDashboardSnapshot(serviceId)`.

- Le cache est géré avec `Map<string, ServiceDashboardSnapshot>`.
- Si le snapshot existe déjà, il est renvoyé rapidement.
- Sinon, il est généré par `buildSnapshot(serviceId)` puis mis en cache.

Pour personnaliser finement :

1. Modifier `buildSnapshot` pour définir les règles de calcul par service.
2. Ajouter si besoin des blocs métier (planning, workflow, stats détaillées) dans un objet par `serviceId`.
3. Faire retourner ces données via `loadDashboardSnapshot`.

## 3) Structure de données attendue

```ts
export interface ServiceDashboardSnapshot {
  serviceLabel: string;
  weekLabel: string;
  occupancyRate: number;
  conflictCount: number;
  pendingValidations: number;
  openPositions: number;
  multiplier: number;
}
```

Cette structure est appliquée dans `dashboard.component.ts` par `applySnapshot(snapshot)` pour mettre à jour :

- Planning
- Statistiques
- Suggestions IA
- Workflow
- Disponibilités

## 4) Gestion des accès

- Les rôles `ADMIN`, `SUPER_ADMIN`, `RH` voient tous les services + `Tous les services`.
- Les autres rôles voient uniquement `Cardiologie`.
- Cette logique est définie dans `resolveServicesForRole()`.
