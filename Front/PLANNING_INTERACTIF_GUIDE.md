# Planning interactif - Guide d'intégration

## Vue d'ensemble

La page est accessible via `Pages > planning` et charge les données selon le service actif sélectionné dans le topbar.

- Route: `#/pages/planning`
- Module: `src/app/demo/components/pages/planning/planning.module.ts`
- Composant racine: `PlanningPageComponent`

## Composants fournis

- `PlanningPageComponent` : orchestration globale, navigation semaine, validation, export, undo/redo
- `PlanningToolbarComponent` : semaine, vue, filtres, export, validation
- `PersonnelListComponent` : panneau gauche (recherche, catégories, statuts, drag)
- `WeeklyPlanningComponent` : grille hebdomadaire
- `PlanningCellComponent` : cellule unitaire drop + drag intra-planning
- `RulesPanelComponent` : règles, conflits, stats, légende

## Services fournis

- `PlanningService`
  - `getPlanning(serviceId, serviceName, weekDate)`
  - `saveAssignment(planningId, assignment)`
  - `deleteAssignment(planningId, assignmentId)`
  - `validatePlanning(planningId)`
  - `detectConflicts(planningId)`
  - `replaceAssignments(planningId, assignments, actionLabel)` (undo/redo)
- `DragDropService`
  - `startDrag(item)` / `clearDrag()` / `validateDrop(...)`
- `RuleValidationService`
  - `validateAssignment(...)`
  - `getViolatedRules(...)`
  - `suggestFixes(...)`
- `ConflictDetectionService`
  - `detectConflicts(planning)`
- `PlanningNotificationService`
  - `showSuccess|showError|showWarning|showInfo`

## Directives drag & drop

- `[appDragDrop]` : rend l'élément draggable et publie l'item courant
- `[appDropZone]` : zone de drop avec validation et classes visuelles

## Modèle de données

Les interfaces sont dans `src/app/demo/api/planning.models.ts` :

- `PlanningData`, `Assignment`, `Personnel`, `Rule`, `Conflict`
- `DragPlanningItem`, `DropTargetCell`, `PlanningStats`

## Configuration des règles par service

Adapter dans `PlanningService.defaultRules()` et/ou dans une table par `serviceId`.

Exemple:

```ts
if (serviceId === 'reanimation') {
  // règle quota spécifique
}
```

## Intégration backend

Remplacer les méthodes mock de `PlanningService` par des appels HTTP:

- `getPlanning` -> `GET /planning?serviceId=...&weekStart=...`
- `saveAssignment` -> `POST /assignments`
- `deleteAssignment` -> `DELETE /assignments/:id`
- `validatePlanning` -> `POST /planning/:id/validate`

Conserver le contrat des interfaces pour limiter les changements UI.

## Tests inclus

- `rule-validation.service.spec.ts`
- `conflict-detection.service.spec.ts`
- `drag-drop.service.spec.ts`

Ils couvrent la validation de drop, la détection des conflits et les règles de quota/double affectation.
