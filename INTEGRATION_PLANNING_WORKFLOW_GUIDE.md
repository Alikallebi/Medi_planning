# Guide d'Intégration Planning → Workflow

## 📋 Table des matières

1. [Vue d'ensemble](#1-vue-densemble)
2. [Intégration Module 2 → Module 3](#2-intégration-module-2--module-3)
3. [Déroulement complet du Workflow](#3-déroulement-complet-du-workflow)
4. [Interfaces utilisateur](#4-interfaces-utilisateur)
5. [Rôles et permissions](#5-rôles-et-permissions)
6. [API et données Backend](#6-api-et-données-backend)
7. [Sécurité et contrôles](#7-sécurité-et-contrôles)
8. [Système de notifications](#8-système-de-notifications)
9. [Plan d'implémentation par étapes](#9-plan-dimplémentation-par-étapes)
10. [Tests à effectuer](#10-tests-à-effectuer)

---

## 1. Vue d'ensemble

### État actuel

✅ **Module 1 - Structure** : Complet (pôles, services, équipes, utilisateurs)
✅ **Module 2 - Planning** : Complet (création, grille interactive, validation technique)
✅ **Module 3 - Workflow** : Partiellement implémenté (modèles, services, composants de validation)

### Ce qui manque

❌ **Connexion Planning → Workflow** : Le bouton "Soumettre pour validation" ne déclenche pas le workflow
❌ **Gestion des statuts** : Les plannings n'ont pas de statut workflow
❌ **Versionning** : La création de nouvelle version après modification n'est pas liée au workflow
❌ **Notifications** : Le système de notifications n'est pas intégré au planning

### Architecture cible

```
┌─────────────────────┐
│   Module Planning   │
│  (Création/Édition) │
└──────────┬──────────┘
           │ submitForValidation()
           ▼
┌─────────────────────┐
│  WorkflowService    │
│   soumettrePlanning()│
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐      ┌──────────────────┐
│  Backend Workflow   │◄────►│  Notifications   │
│   API Endpoints     │      └──────────────────┘
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ Module Validation   │
│ (Inbox/Dashboard)   │
└─────────────────────┘
```

---

## 2. Intégration Module 2 → Module 3

### 2.1. Modification du modèle PlanningData

**Fichier** : `Front/src/app/demo/api/planning.models.ts`

```typescript
export type WorkflowStatus = 
    | 'BROUILLON'
    | 'EN_ATTENTE_VALIDATION_N1'
    | 'EN_ATTENTE_VALIDATION_N2'
    | 'EN_ATTENTE_VALIDATION_RH'
    | 'EN_ATTENTE_VALIDATION_FINALE'
    | 'VALIDE'
    | 'REJETE'
    | 'EN_CORRECTION';

export interface PlanningData {
    id: string;
    serviceId: string;
    serviceName: string;
    weekStart: Date;
    weekEnd: Date;
    assignments: Assignment[];
    personnel: Personnel[];
    rules: Rule[];
    conflicts: Conflict[];
    history: PlanningHistoryEntry[];
    
    // ✨ NOUVEAUX CHAMPS WORKFLOW
    workflowStatus?: WorkflowStatus;           // Statut du workflow
    workflowConfigId?: number;                 // ID de la config workflow du service
    version?: string;                          // Version du planning (1.0, 1.1, 2.0...)
    createdBy?: string;                        // Créateur du planning
    submittedAt?: Date;                        // Date de soumission
    validatedAt?: Date;                        // Date de validation finale
    canSubmit?: boolean;                       // Peut être soumis?
    canModify?: boolean;                       // Peut être modifié?
}
```

### 2.2. Enrichissement du PlanningService

**Fichier** : `Front/src/app/demo/service/planning.service.ts`

**Ajouter ces méthodes :**

```typescript
import { WorkflowService } from 'src/app/features/workflow/services/workflow.service';

@Injectable({ providedIn: 'root' })
export class PlanningService {
    
    constructor(
        private http: HttpClient,
        private conflictDetectionService: ConflictDetectionService,
        private workflowService: WorkflowService  // ✨ INJECTION
    ) { }

    /**
     * ✨ NOUVELLE MÉTHODE : Soumettre un planning au workflow
     */
    submitPlanningToWorkflow(planningId: string, message?: string): Observable<any> {
        const planning = this.getById(planningId);
        if (!planning) {
            return throwError(() => new Error('Planning introuvable'));
        }

        // Vérifier que le planning peut être soumis
        if (planning.workflowStatus && planning.workflowStatus !== 'BROUILLON') {
            return throwError(() => new Error('Ce planning ne peut pas être soumis'));
        }

        // Vérifier qu'il n'y a pas de conflits bloquants
        const criticalConflicts = planning.conflicts.filter(c => c.severity === 'critical');
        if (criticalConflicts.length > 0) {
            return throwError(() => new Error('Le planning contient des conflits bloquants'));
        }

        // Convertir l'ID string en number pour l'API workflow
        const numericId = this.extractNumericId(planningId);

        // Appeler le service workflow
        return this.workflowService.soumettrePlanning(numericId, message).pipe(
            tap(workflowPlanning => {
                // Mettre à jour le planning local
                planning.workflowStatus = 'EN_ATTENTE_VALIDATION_N1';
                planning.submittedAt = new Date();
                planning.history.unshift(this.createHistoryEntry(
                    'SOUMISSION',
                    message || 'Planning soumis pour validation'
                ));
                this.persist(planning);
            })
        );
    }

    /**
     * ✨ NOUVELLE MÉTHODE : Vérifier si un planning peut être soumis
     */
    canSubmitPlanning(planningId: string): Observable<{ canSubmit: boolean; reason?: string }> {
        const planning = this.getById(planningId);
        if (!planning) {
            return of({ canSubmit: false, reason: 'Planning introuvable' });
        }

        // Vérifier le statut
        if (planning.workflowStatus && planning.workflowStatus !== 'BROUILLON') {
            return of({ canSubmit: false, reason: 'Planning déjà soumis ou validé' });
        }

        // Vérifier les conflits critiques
        const criticalConflicts = planning.conflicts.filter(c => c.severity === 'critical');
        if (criticalConflicts.length > 0) {
            return of({ 
                canSubmit: false, 
                reason: `${criticalConflicts.length} conflit(s) bloquant(s)`
            });
        }

        // Vérifier qu'une config workflow existe pour ce service
        return this.workflowService.getWorkflowConfigByService(Number(planning.serviceId)).pipe(
            map(() => ({ canSubmit: true })),
            catchError(() => of({ 
                canSubmit: false, 
                reason: 'Aucune configuration workflow pour ce service'
            }))
        );
    }

    /**
     * ✨ NOUVELLE MÉTHODE : Créer une nouvelle version d'un planning validé
     */
    createNewVersion(planningId: string, motif: string, impact: 'mineure' | 'majeure'): Observable<PlanningData> {
        const planning = this.getById(planningId);
        if (!planning) {
            return throwError(() => new Error('Planning introuvable'));
        }

        const numericId = this.extractNumericId(planningId);

        return this.workflowService.creerNouvelleVersion(numericId, {
            motif,
            typeImpact: impact
        }).pipe(
            switchMap(version => {
                // Créer une copie du planning avec nouvelle version
                const newVersion = version.numeroVersion;
                const newPlanningId = `${planning.serviceId}_${planning.weekStart.toISOString()}_v${newVersion}`;
                
                const newPlanning: PlanningData = {
                    ...planning,
                    id: newPlanningId,
                    version: newVersion,
                    workflowStatus: impact === 'mineure' ? 'EN_ATTENTE_VALIDATION_N2' : 'BROUILLON',
                    history: [{
                        id: Date.now().toString(),
                        at: new Date(),
                        author: 'current-user',
                        action: 'NOUVELLE_VERSION',
                        details: `Version ${newVersion} créée - ${motif}`
                    }, ...planning.history]
                };

                this.cache.set(newPlanningId, newPlanning);
                this.saveCache();
                return of(newPlanning);
            })
        );
    }

    /**
     * Helper : Extraire l'ID numérique d'un planningId
     */
    private extractNumericId(planningId: string): number {
        // Si l'ID contient déjà un numéro côté backend, l'extraire
        // Sinon, générer un hash cohérent
        const match = planningId.match(/\d+$/);
        if (match) {
            return Number(match[0]);
        }
        // Générer un ID numérique à partir du hash du string
        let hash = 0;
        for (let i = 0; i < planningId.length; i++) {
            hash = ((hash << 5) - hash) + planningId.charCodeAt(i);
            hash = hash & hash;
        }
        return Math.abs(hash);
    }
}
```

### 2.3. Modification du PlanningPageComponent

**Fichier** : `Front/src/app/demo/components/pages/planning/planning-page.component.ts`

**Remplacer la méthode `submitForValidation()` :**

```typescript
export class PlanningPageComponent implements OnInit, OnDestroy {
    
    // ✨ NOUVELLES PROPRIÉTÉS
    canSubmitPlanning = false;
    submitCheckLoading = false;
    showVersionModal = false;
    
    ngOnInit(): void {
        // Code existant...
        
        // ✨ Vérifier si le planning peut être soumis
        this.planningService.currentPlanning$
            .pipe(
                takeUntil(this.destroy$),
                switchMap(planning => {
                    if (!planning) {
                        return of({ canSubmit: false });
                    }
                    return this.planningService.canSubmitPlanning(planning.id);
                })
            )
            .subscribe(result => {
                this.canSubmitPlanning = result.canSubmit;
            });
    }
    
    /**
     * ✨ MÉTHODE RÉÉCRITE : Soumettre le planning au workflow
     */
    submitForValidation(): void {
        if (!this.planningData) {
            return;
        }

        // Vérifier si c'est une modification d'un planning déjà validé
        if (this.planningData.workflowStatus === 'VALIDE') {
            this.showVersionModal = true;
            return;
        }

        // Sauvegarder d'abord toutes les modifications en cours
        this.loading = true;
        this.propagateCurrentWeekAcrossSelectedPeriodIfNeeded()
            .pipe(
                switchMap(() => this.planningService.validatePlanning(this.planningData!.id)),
                switchMap(validationResult => {
                    if (!validationResult.valid) {
                        this.planningNotificationService.showError('Le planning contient des erreurs de validation');
                        return throwError(() => new Error('Validation failed'));
                    }
                    return this.planningService.submitPlanningToWorkflow(
                        this.planningData!.id,
                        'Planning soumis pour validation'
                    );
                }),
                takeUntil(this.destroy$)
            )
            .subscribe({
                next: () => {
                    this.loading = false;
                    this.planningNotificationService.showSuccess(
                        'Planning soumis avec succès ! Il est maintenant en attente de validation.'
                    );
                    
                    // Rediriger vers la page "Mes soumissions"
                    setTimeout(() => {
                        this.router.navigate(['/workflow/mes-soumissions']);
                    }, 2000);
                },
                error: (error) => {
                    this.loading = false;
                    this.planningNotificationService.showError(
                        error.message || 'Erreur lors de la soumission du planning'
                    );
                }
            });
    }

    /**
     * ✨ NOUVELLE MÉTHODE : Créer une nouvelle version après modification
     */
    onConfirmNewVersion(data: { motif: string; impact: 'mineure' | 'majeure' }): void {
        if (!this.planningData) {
            return;
        }

        this.loading = true;
        this.planningService.createNewVersion(
            this.planningData.id,
            data.motif,
            data.impact
        ).pipe(takeUntil(this.destroy$))
        .subscribe({
            next: (newPlanning) => {
                this.loading = false;
                this.showVersionModal = false;
                this.planningNotificationService.showSuccess(
                    `Nouvelle version ${newPlanning.version} créée avec succès`
                );
                
                if (data.impact === 'majeure') {
                    this.planningNotificationService.showInfo(
                        'Le planning repart en validation complète'
                    );
                } else {
                    this.planningNotificationService.showInfo(
                        'Le planning repart à l\'étape N+2'
                    );
                }
                
                // Recharger le planning
                this.loadPlanning();
            },
            error: (error) => {
                this.loading = false;
                this.showVersionModal = false;
                this.planningNotificationService.showError(
                    'Erreur lors de la création de la nouvelle version'
                );
            }
        });
    }
}
```

### 2.4. Modification du PlanningToolbarComponent

**Fichier** : `Front/src/app/demo/components/pages/planning/planning-toolbar.component.ts`

**Ajouter les inputs/outputs :**

```typescript
export class PlanningToolbarComponent {
    // Props existantes...
    
    // ✨ NOUVELLES PROPRIÉTÉS
    @Input() workflowStatus?: string;
    @Input() canSubmit = false;
    @Input() hasVersions = false;
    
    @Output() submitForValidation = new EventEmitter<void>();
    @Output() openVersionHistory = new EventEmitter<void>();
    
    get statusBadgeClass(): string {
        switch (this.workflowStatus) {
            case 'BROUILLON': return 'badge-draft';
            case 'VALIDE': return 'badge-success';
            case 'REJETE': return 'badge-danger';
            case 'EN_CORRECTION': return 'badge-warning';
            default: return 'badge-info';
        }
    }
    
    get statusLabel(): string {
        switch (this.workflowStatus) {
            case 'BROUILLON': return 'Brouillon';
            case 'VALIDE': return 'Validé';
            case 'REJETE': return 'Rejeté';
            case 'EN_CORRECTION': return 'En correction';
            case 'EN_ATTENTE_VALIDATION_N1': return 'En attente N+1';
            case 'EN_ATTENTE_VALIDATION_N2': return 'En attente N+2';
            case 'EN_ATTENTE_VALIDATION_RH': return 'En attente RH';
            case 'EN_ATTENTE_VALIDATION_FINALE': return 'Validation finale';
            default: return '';
        }
    }
}
```

**Fichier** : `Front/src/app/demo/components/pages/planning/planning-toolbar.component.html`

**Ajouter dans la barre d'outils :**

```html
<!-- Badge de statut workflow -->
<div class="status-indicator" *ngIf="workflowStatus">
    <span class="badge" [ngClass]="statusBadgeClass">
        <i class="pi pi-circle-fill"></i>
        {{ statusLabel }}
    </span>
</div>

<!-- Bouton Soumettre pour validation -->
<button 
    *ngIf="canSubmit && workflowStatus === 'BROUILLON'"
    class="btn btn-primary"
    (click)="submitForValidation.emit()"
    [disabled]="loading">
    <i class="pi pi-send"></i>
    Soumettre pour validation
</button>

<!-- Bouton Historique des versions -->
<button 
    *ngIf="hasVersions"
    class="btn btn-outline"
    (click)="openVersionHistory.emit()">
    <i class="pi pi-history"></i>
    Versions
</button>
```

---

## 3. Déroulement complet du Workflow

### 3.1. Flux de soumission

```
┌─────────────────────┐
│  PLANNING CRÉÉ      │
│  (Statut: BROUILLON)│
└──────────┬──────────┘
           │
           │ Utilisateur clique "Soumettre"
           │
           ▼
┌─────────────────────┐
│  VÉRIFICATIONS      │◄──── Conflits bloquants?
│  - Conflits critiques│◄──── Config workflow existe?
│  - Validation règles │◄──── Droits utilisateur?
└──────────┬──────────┘
           │ ✓ Tout OK
           ▼
┌─────────────────────┐
│ soumettrePlanning() │
│  - Statut → N+1     │
│  - Historique créé  │
│  - Notification N+1 │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ VALIDATION INBOX N+1│
│ (Responsable service│
└─────────────────────┘
```

### 3.2. Flux de validation par étapes

**Étape 1 : Validation N+1 (Responsable de service)**

```typescript
// Dans validation-detail.component.ts
onApprouver(): void {
    this.workflowService.approuverEtape(this.planningId, this.commentaire)
        .subscribe(updatedPlanning => {
            // Le backend a mis à jour le statut → EN_ATTENTE_VALIDATION_N2
            // Le backend a notifié le validateur N+2
            this.showSuccess('Planning approuvé et transféré à l\'étape suivante');
            this.router.navigate(['/workflow/validation-inbox']);
        });
}

onRejeter(): void {
    this.workflowService.rejeterPlanning(this.planningId, this.motif, this.commentaire)
        .subscribe(updatedPlanning => {
            // Le backend a mis à jour le statut → REJETE
            // Le backend a notifié le créateur
            this.showSuccess('Planning rejeté. Le créateur a été notifié.');
            this.router.navigate(['/workflow/validation-inbox']);
        });
}
```

**Étape 2 : Validation N+2**

Même processus, le planning passe à `EN_ATTENTE_VALIDATION_RH` ou `EN_ATTENTE_VALIDATION_FINALE` selon la configuration.

**Étape 3 : Validation finale (Super Admin uniquement)**

```typescript
// Guard spécial pour cette route
{
    path: 'validation-finale',
    component: ValidationFinaleComponent,
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: ['super-admin'] }
}

// Dans le composant
onValiderDefinitivement(): void {
    this.workflowService.validerFinalement(this.planningId, this.commentaire)
        .subscribe(updatedPlanning => {
            // Le backend a mis à jour le statut → VALIDE
            // Le backend a notifié tous les acteurs
            this.showSuccess('Planning validé définitivement !');
        });
}
```

### 3.3. Flux de rejet et correction

```
┌─────────────────────┐
│  PLANNING REJETÉ    │
│  (Notification envoyée│
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  CRÉATEUR NOTIFIÉ   │
│  - Email            │
│  - Notif in-app     │
│  - Motif visible    │
└──────────┬──────────┘
           │ Créateur ouvre le planning
           ▼
┌─────────────────────┐
│ MODIFICATION        │
│ Statut: EN_CORRECTION│
└──────────┬──────────┘
           │ Corrections faites
           ▼
┌─────────────────────┐
│ RE-SOUMISSION       │
│ Repart en N+1       │
└─────────────────────┘
```

### 3.4. Flux de versionning

**Déclencheur** : Modification d'un planning avec status `VALIDE`

```typescript
// Dans planning-page.component.ts
onCellChanged(cell: any): void {
    if (this.planningData?.workflowStatus === 'VALIDE') {
        // Ouvrir automatiquement la modale de nouvelle version
        this.showVersionModal = true;
        this.pendingChanges = cell; // Stocker les changements en attente
    } else {
        // Sauvegarder normalement
        this.saveAssignment(cell);
    }
}
```

**Modale de création de version** : `new-version-modal.component.ts`

```typescript
export interface NewVersionData {
    motif: string;
    typeImpact: 'mineure' | 'majeure';
}

@Component({
    selector: 'app-new-version-modal',
    template: `
        <div class="modal-overlay" *ngIf="visible">
            <div class="modal-content">
                <h3>Créer une nouvelle version</h3>
                <p>Ce planning est déjà validé. Toute modification nécessite une nouvelle version.</p>
                
                <div class="form-group">
                    <label>Motif de la modification *</label>
                    <textarea [(ngModel)]="motif" rows="3"></textarea>
                </div>
                
                <div class="form-group">
                    <label>Type d'impact *</label>
                    <div class="radio-group">
                        <label>
                            <input type="radio" [(ngModel)]="typeImpact" value="mineure">
                            Mineure (repart à l'étape N+2)
                        </label>
                        <label>
                            <input type="radio" [(ngModel)]="typeImpact" value="majeure">
                            Majeure (repart en validation complète)
                        </label>
                    </div>
                </div>
                
                <div class="modal-actions">
                    <button (click)="onCancel()">Annuler</button>
                    <button (click)="onCreate()" [disabled]="!isValid">Créer la version</button>
                </div>
            </div>
        </div>
    `
})
export class NewVersionModalComponent {
    @Input() visible = false;
    @Output() create = new EventEmitter<NewVersionData>();
    @Output() cancel = new EventEmitter<void>();
    
    motif = '';
    typeImpact: 'mineure' | 'majeure' = 'mineure';
    
    get isValid(): boolean {
        return this.motif.trim().length > 0;
    }
    
    onCreate(): void {
        this.create.emit({ motif: this.motif, typeImpact: this.typeImpact });
    }
    
    onCancel(): void {
        this.cancel.emit();
    }
}
```

---

## 4. Interfaces utilisateur

### 4.1. Composant "Mes Soumissions"

**Créer** : `Front/src/app/features/workflow/components/mes-soumissions/mes-soumissions.component.ts`

```typescript
@Component({
    selector: 'app-mes-soumissions',
    templateUrl: './mes-soumissions.component.html',
    styleUrls: ['./mes-soumissions.component.scss']
})
export class MesSoumissionsComponent implements OnInit {
    soumissions: PlanningWorkflow[] = [];
    loading = false;
    
    constructor(
        private workflowService: WorkflowService,
        private router: Router
    ) {}
    
    ngOnInit(): void {
        this.loadSoumissions();
    }
    
    loadSoumissions(): void {
        this.loading = true;
        this.workflowService.getMesSoumissions()
            .subscribe({
                next: (plannings) => {
                    this.soumissions = plannings;
                    this.loading = false;
                },
                error: () => {
                    this.loading = false;
                }
            });
    }
    
    viewDetails(planningId: number): void {
        this.router.navigate(['/workflow/validation', planningId]);
    }
    
    canCancel(planning: PlanningWorkflow): boolean {
        return planning.workflowStatus?.status === 'EN_ATTENTE_VALIDATION_N1';
    }
    
    cancelSubmission(planningId: number): void {
        if (confirm('Voulez-vous vraiment annuler cette soumission ?')) {
            this.workflowService.annulerSoumission(planningId)
                .subscribe(() => {
                    this.loadSoumissions();
                });
        }
    }
}
```

**Template** : `mes-soumissions.component.html`

```html
<div class="page-container">
    <h2>Mes soumissions</h2>
    
    <div class="filters">
        <button (click)="filterStatus = 'all'" [class.active]="filterStatus === 'all'">
            Tous
        </button>
        <button (click)="filterStatus = 'EN_ATTENTE'" [class.active]="filterStatus === 'EN_ATTENTE'">
            En attente
        </button>
        <button (click)="filterStatus = 'VALIDE'" [class.active]="filterStatus === 'VALIDE'">
            Validés
        </button>
        <button (click)="filterStatus = 'REJETE'" [class.active]="filterStatus === 'REJETE'">
            Rejetés
        </button>
    </div>
    
    <div class="soumissions-list" *ngIf="!loading">
        <div class="soumission-card" *ngFor="let planning of soumissions">
            <div class="card-header">
                <h3>{{ planning.serviceName }} - Semaine du {{ planning.weekStart | date:'dd/MM/yyyy' }}</h3>
                <span class="badge" [ngClass]="getStatusClass(planning)">
                    {{ getStatusLabel(planning) }}
                </span>
            </div>
            
            <div class="card-body">
                <p><strong>Soumis le :</strong> {{ planning.submittedAt | date:'dd/MM/yyyy à HH:mm' }}</p>
                <p><strong>Étape actuelle :</strong> {{ getCurrentStepLabel(planning) }}</p>
                <p *ngIf="planning.version"><strong>Version :</strong> {{ planning.version }}</p>
            </div>
            
            <div class="card-actions">
                <button (click)="viewDetails(planning.id)">Voir les détails</button>
                <button 
                    *ngIf="canCancel(planning)"
                    (click)="cancelSubmission(planning.id)"
                    class="btn-danger">
                    Annuler
                </button>
            </div>
        </div>
    </div>
    
    <div class="loading-spinner" *ngIf="loading">
        Chargement...
    </div>
</div>
```

### 4.2. Badge de statut dans la barre d'outils du planning

**Styles** : `planning-toolbar.component.css`

```css
.status-indicator {
    display: inline-flex;
    align-items: center;
    padding: 4px 12px;
    border-radius: 4px;
    font-size: 0.9rem;
    font-weight: 500;
}

.badge-draft {
    background-color: #e0e0e0;
    color: #616161;
}

.badge-success {
    background-color: #4caf50;
    color: white;
}

.badge-danger {
    background-color: #f44336;
    color: white;
}

.badge-warning {
    background-color: #ff9800;
    color: white;
}

.badge-info {
    background-color: #2196f3;
    color: white;
}

.badge .pi {
    font-size: 0.6rem;
    margin-right: 4px;
}
```

---

## 5. Rôles et permissions

### 5.1. Matrice des droits

| Rôle | Créer planning | Soumettre | Valider N+1 | Valider N+2 | Valider Finale | Config | Audit |
|------|----------------|-----------|-------------|-------------|----------------|--------|-------|
| **Super Admin** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Admin GTA** | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **Chef de Pôle** | ✅ | ✅ | ✅ (son pôle) | ✅ (son pôle) | ❌ | ❌ | ❌ |
| **Chef de Service** | ✅ | ✅ | ✅ (son service) | ❌ | ❌ | ❌ | ❌ |
| **Validateur RH** | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Staff** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

### 5.2. Implémentation des Guards

**RoleGuard** : `Front/src/app/features/workflow/guards/role.guard.ts` (déjà existant)

**PerimeterGuard** : `Front/src/app/features/workflow/guards/perimeter.guard.ts` (déjà existant)

**Nouveau : SubmissionGuard**

```typescript
@Injectable({ providedIn: 'root' })
export class SubmissionGuard implements CanActivate {
    constructor(
        private authService: AuthService,
        private planningService: PlanningService,
        private router: Router
    ) {}
    
    canActivate(route: ActivatedRouteSnapshot): Observable<boolean> {
        const planningId = route.params['id'];
        const user = this.authService.getCurrentUser();
        
        if (!user) {
            this.router.navigate(['/auth/login']);
            return of(false);
        }
        
        return this.planningService.canSubmitPlanning(planningId).pipe(
            map(result => {
                if (!result.canSubmit) {
                    console.warn('Cannot submit:', result.reason);
                    return false;
                }
                return true;
            })
        );
    }
}
```

### 5.3. Configuration des routes avec guards

**Fichier** : `Front/src/app/features/workflow/workflow.module.ts`

```typescript
RouterModule.forChild([
    { path: '', redirectTo: 'validation-inbox', pathMatch: 'full' },
    
    // Inbox de validation
    { 
        path: 'validation-inbox', 
        component: ValidationInboxComponent,
        canActivate: [AuthGuard, RoleGuard],
        data: { 
            roles: ['super-admin', 'admin-gta', 'chef-pole', 'chef-service', 'validateur-rh']
        }
    },
    
    // Détail de validation
    { 
        path: 'validation/:id', 
        component: ValidationDetailComponent,
        canActivate: [AuthGuard, PerimeterGuard]
    },
    
    // Mes soumissions
    {
        path: 'mes-soumissions',
        component: MesSoumissionsComponent,
        canActivate: [AuthGuard]
    },
    
    // Dashboard admin
    {
        path: 'admin-dashboard',
        component: AdminDashboardComponent,
        canActivate: [AuthGuard, RoleGuard],
        data: { roles: ['super-admin', 'admin-gta'] }
    },
    
    // Validation finale (Super Admin uniquement)
    {
        path: 'validation-finale',
        component: ValidationFinaleComponent,
        canActivate: [AuthGuard, RoleGuard],
        data: { roles: ['super-admin'] }
    },
    
    // Audit trail
    {
        path: 'audit-trail',
        component: AuditTrailComponent,
        canActivate: [AuthGuard, RoleGuard],
        data: { roles: ['super-admin', 'admin-gta'] }
    }
])
```

---

## 6. API et données Backend

### 6.1. Endpoints nécessaires (Backend .NET)

**Fichier** : `Backend/Program.cs`

```csharp
// ✅ DÉJÀ EXISTANTS
app.MapGet("/api/workflow/plannings", ...);
app.MapGet("/api/workflow/plannings/{id:int}", ...);
app.MapPost("/api/workflow/plannings/{id:int}/approuver", ...);
app.MapPost("/api/workflow/plannings/{id:int}/rejeter", ...);
app.MapPost("/api/workflow/plannings/{id:int}/demander-modification", ...);

// ✨ À AJOUTER
// Soumettre un planning existant (depuis le module Planning)
app.MapPost("/api/workflow/plannings/{id:int}/soumettre", 
    async (int id, WorkflowSubmissionDTO dto, WorkflowStore store) =>
{
    var submitterId = dto.SubmitterId ?? "current-user";
    var submitterName = dto.SubmitterName ?? "Utilisateur";
    var message = dto.Message;
    
    var planning = await store.SoumettreExistingPlanningAsync(id, submitterId, submitterName, message);
    return planning != null ? Results.Ok(planning) : Results.NotFound();
});

// Annuler une soumission
app.MapPost("/api/workflow/plannings/{id:int}/annuler-soumission",
    async (int id, WorkflowStore store) =>
{
    var planning = await store.AnnulerSoumissionAsync(id);
    return planning != null ? Results.Ok(planning) : Results.BadRequest("Cannot cancel submission");
});

// Mes soumissions
app.MapGet("/api/workflow/plannings/mes-soumissions",
    async (string userId, WorkflowStore store) =>
{
    var plannings = await store.GetPlanningsByCreatorAsync(userId);
    return Results.Ok(plannings);
});

// Validation finale (Super Admin)
app.MapPost("/api/workflow/plannings/{id:int}/valider-finalement",
    async (int id, ApprobationDTO dto, WorkflowStore store) =>
{
    // Vérifier que l'utilisateur est Super Admin
    var planning = await store.ValiderFinalementAsync(id, dto);
    return planning != null ? Results.Ok(planning) : Results.NotFound();
});

// Créer nouvelle version
app.MapPost("/api/workflow/plannings/{id:int}/version",
    async (int id, NouvelleVersionDTO dto, WorkflowStore store) =>
{
    var version = await store.CreerNouvelleVersionAsync(id, dto);
    return Results.Ok(version);
});

// Historique des versions
app.MapGet("/api/workflow/plannings/{id:int}/versions",
    async (int id, WorkflowStore store) =>
{
    var versions = await store.GetVersionsAsync(id);
    return Results.Ok(versions);
});
```

### 6.2. DTOs nécessaires

**Fichier** : `Backend/Workflow/Models.cs`

```csharp
// ✨ AJOUTER
public record WorkflowSubmissionDTO(
    string? SubmitterId,
    string? SubmitterName,
    string? Message
);

public record NouvelleVersionDTO(
    string Motif,
    string TypeImpact  // "mineure" | "majeure"
);

public record Version(
    int Id,
    int PlanningId,
    string NumeroVersion,  // "1.0", "1.1", "2.0"
    string Motif,
    string TypeImpact,
    DateTime CreatedAt,
    string CreatedBy
);
```

### 6.3. Méthodes à implémenter dans WorkflowStore

**Fichier** : `Backend/Workflow/WorkflowStore.cs`

```csharp
public async Task<PlanningWorkflow?> AnnulerSoumissionAsync(int planningId)
{
    if (!_plannings.TryGetValue(planningId, out var planning))
        return null;
    
    // Vérifier que le planning est bien annulable (seulement à la 1ère étape)
    if (planning.WorkflowStatus.Status != WorkflowStatut.EN_ATTENTE_VALIDATION_N1)
        return null;
    
    var updated = planning with
    {
        WorkflowStatus = planning.WorkflowStatus with
        {
            Status = WorkflowStatut.BROUILLON,
            ChangedAt = DateTime.UtcNow,
            ChangedBy = "creator"
        }
    };
    
    _plannings[planningId] = updated;
    
    // Enregistrer dans l'historique
    _history.Add(new ValidationHistoryItem
    {
        PlanningId = planningId,
        EtapeOrdre = 0,
        Action = ActionType.ANNULATION,
        ValidatorId = "creator",
        ValidatorName = "Créateur",
        Commentaire = "Soumission annulée",
        CreatedAt = DateTime.UtcNow
    });
    
    return updated;
}

public async Task<List<PlanningWorkflow>> GetPlanningsByCreatorAsync(string userId)
{
    return await Task.FromResult(
        _plannings.Values
            .Where(p => p.CreatedBy == userId)
            .OrderByDescending(p => p.SubmittedAt ?? p.CreatedAt)
            .ToList()
    );
}

public async Task<PlanningWorkflow?> ValiderFinalementAsync(int planningId, ApprobationDTO dto)
{
    if (!_plannings.TryGetValue(planningId, out var planning))
        return null;
    
    // Vérifier que le planning est à la dernière étape
    if (planning.WorkflowStatus.Status != WorkflowStatut.EN_ATTENTE_VALIDATION_FINALE)
        return null;
    
    var updated = planning with
    {
        WorkflowStatus = planning.WorkflowStatus with
        {
            Status = WorkflowStatut.VALIDE,
            ChangedAt = DateTime.UtcNow,
            ChangedBy = dto.ValidatorId ?? "super-admin"
        }
    };
    
    _plannings[planningId] = updated;
    
    // Enregistrer dans l'historique
    _history.Add(new ValidationHistoryItem
    {
        PlanningId = planningId,
        EtapeOrdre = 99,  // Validation finale
        Action = ActionType.APPROBATION,
        ValidatorId = dto.ValidatorId ?? "super-admin",
        ValidatorName = dto.ValidatorName ?? "Super Admin",
        Commentaire = dto.Commentaire ?? "Validation finale",
        CreatedAt = DateTime.UtcNow
    });
    
    // Notifier tous les acteurs
    CreateNotificationForAllActors(planningId, NotificationType.WORKFLOW_APPROVED, "Planning validé définitivement");
    
    return updated;
}

public async Task<Version> CreerNouvelleVersionAsync(int planningId, NouvelleVersionDTO dto)
{
    // Générer le numéro de version
    var versions = await GetVersionsAsync(planningId);
    var lastVersion = versions.LastOrDefault();
    var newVersionNumber = GenerateNextVersion(lastVersion?.NumeroVersion, dto.TypeImpact);
    
    var version = new Version(
        Id: _versions.Count + 1,
        PlanningId: planningId,
        NumeroVersion: newVersionNumber,
        Motif: dto.Motif,
        TypeImpact: dto.TypeImpact,
        CreatedAt: DateTime.UtcNow,
        CreatedBy: "current-user"
    );
    
    _versions.Add(version);
    
    // Mettre à jour le statut du planning selon l'impact
    if (_plannings.TryGetValue(planningId, out var planning))
    {
        var newStatus = dto.TypeImpact == "majeure" 
            ? WorkflowStatut.EN_ATTENTE_VALIDATION_N1 
            : WorkflowStatut.EN_ATTENTE_VALIDATION_N2;
        
        var updated = planning with
        {
            WorkflowStatus = planning.WorkflowStatus with
            {
                Status = newStatus,
                CurrentStepIndex = dto.TypeImpact == "majeure" ? 0 : 1,
                ChangedAt = DateTime.UtcNow
            }
        };
        
        _plannings[planningId] = updated;
    }
    
    return version;
}

public async Task<List<Version>> GetVersionsAsync(int planningId)
{
    return await Task.FromResult(
        _versions.Where(v => v.PlanningId == planningId).ToList()
    );
}

private string GenerateNextVersion(string? currentVersion, string impact)
{
    if (string.IsNullOrEmpty(currentVersion))
        return "1.0";
    
    var parts = currentVersion.Split('.');
    var major = int.Parse(parts[0]);
    var minor = parts.Length > 1 ? int.Parse(parts[1]) : 0;
    
    if (impact == "majeure")
        return $"{major + 1}.0";
    else
        return $"{major}.{minor + 1}";
}
```

---

## 7. Sécurité et contrôles

### 7.1. Validation côté frontend

```typescript
// Dans planning.service.ts
canSubmitPlanning(planningId: string): Observable<{ canSubmit: boolean; reason?: string }> {
    const planning = this.getById(planningId);
    
    // ✅ CHECK 1 : Planning existe
    if (!planning) {
        return of({ canSubmit: false, reason: 'Planning introuvable' });
    }
    
    // ✅ CHECK 2 : Statut autorisé
    if (planning.workflowStatus && !['BROUILLON', 'EN_CORRECTION'].includes(planning.workflowStatus)) {
        return of({ canSubmit: false, reason: 'Planning déjà soumis ou validé' });
    }
    
    // ✅ CHECK 3 : Pas de conflits bloquants
    const criticalConflicts = planning.conflicts.filter(c => c.severity === 'critical');
    if (criticalConflicts.length > 0) {
        return of({ 
            canSubmit: false, 
            reason: `${criticalConflicts.length} conflit(s) bloquant(s) à résoudre`
        });
    }
    
    // ✅ CHECK 4 : Planning non vide
    if (planning.assignments.length === 0) {
        return of({ canSubmit: false, reason: 'Le planning est vide' });
    }
    
    // ✅ CHECK 5 : Configuration workflow existe
    return this.workflowService.getWorkflowConfigByService(Number(planning.serviceId)).pipe(
        map(() => ({ canSubmit: true })),
        catchError(() => of({ 
            canSubmit: false, 
            reason: 'Aucune configuration workflow pour ce service'
        }))
    );
}
```

### 7.2. Validation côté backend

```csharp
// Dans Program.cs
app.MapPost("/api/workflow/plannings/{id:int}/soumettre", 
    async (int id, WorkflowSubmissionDTO dto, WorkflowStore store, IHttpContextAccessor ctx) =>
{
    // ✅ CHECK 1 : Utilisateur authentifié
    var userId = ctx.HttpContext?.User?.Identity?.Name;
    if (string.IsNullOrEmpty(userId))
        return Results.Unauthorized();
    
    // ✅ CHECK 2 : Planning existe
    var existing = await store.GetPlanningWorkflowAsync(id);
    if (existing == null)
        return Results.NotFound("Planning introuvable");
    
    // ✅ CHECK 3 : L'utilisateur est le créateur
    if (existing.CreatedBy != userId)
        return Results.Forbid();
    
    // ✅ CHECK 4 : Statut autorisé
    var allowedStatuses = new[] { WorkflowStatut.BROUILLON, WorkflowStatut.EN_CORRECTION };
    if (!allowedStatuses.Contains(existing.WorkflowStatus.Status))
        return Results.BadRequest("Ce planning ne peut pas être soumis");
    
    // ✅ CHECK 5 : Configuration workflow existe
    var config = await store.GetWorkflowConfigByServiceAsync(existing.ServiceId);
    if (config == null)
        return Results.BadRequest("Aucune configuration workflow pour ce service");
    
    // ✅ Tout est OK, soumettre
    var planning = await store.SoumettreExistingPlanningAsync(id, userId, dto.SubmitterName, dto.Message);
    return Results.Ok(planning);
});
```

### 7.3. Gestion des erreurs

```typescript
// Service d'erreurs centralisé
@Injectable({ providedIn: 'root' })
export class WorkflowErrorHandler {
    handleError(error: any): string {
        if (error.status === 401) {
            return 'Vous devez être connecté pour effectuer cette action';
        }
        if (error.status === 403) {
            return 'Vous n\'avez pas les droits pour effectuer cette action';
        }
        if (error.status === 404) {
            return 'Planning introuvable';
        }
        if (error.status === 400) {
            return error.error?.message || 'Données invalides';
        }
        return 'Une erreur est survenue. Veuillez réessayer.';
    }
}
```

---

## 8. Système de notifications

### 8.1. Structure des notifications

**Fichier** : `Front/src/app/demo/service/notification-hub.service.ts` (déjà existant)

**À améliorer avec :**

```typescript
export interface WorkflowNotification {
    id: string;
    type: 'WORKFLOW_SUBMITTED' 
        | 'WORKFLOW_APPROVED' 
        | 'WORKFLOW_REJECTED' 
        | 'WORKFLOW_REMINDER' 
        | 'VERSION_CREATED' 
        | 'WORKFLOW_MODIFICATION_REQUESTED';
    title: string;
    message: string;
    planningId: number;
    serviceName: string;
    weekStart: Date;
    isRead: boolean;
    createdAt: Date;
    actionUrl: string;  // URL vers laquelle rediriger
    priority: 'low' | 'normal' | 'high' | 'urgent';
}

@Injectable({ providedIn: 'root' })
export class NotificationHubService {
    private notifications$ = new BehaviorSubject<WorkflowNotification[]>([]);
    private unreadCount$ = new BehaviorSubject<number>(0);
    
    constructor(private http: HttpClient) {
        this.loadNotifications();
    }
    
    getNotifications(): Observable<WorkflowNotification[]> {
        return this.notifications$.asObservable();
    }
    
    getUnreadCount(): Observable<number> {
        return this.unreadCount$.asObservable();
    }
    
    loadNotifications(): void {
        this.http.get<WorkflowNotification[]>(`${environment.apiBaseUrl}/api/notifications`)
            .subscribe(notifications => {
                this.notifications$.next(notifications);
                this.unreadCount$.next(notifications.filter(n => !n.isRead).length);
            });
    }
    
    markAsRead(notificationId: string): Observable<void> {
        return this.http.post<void>(
            `${environment.apiBaseUrl}/api/notifications/${notificationId}/read`, 
            {}
        ).pipe(
            tap(() => {
                const current = this.notifications$.value;
                const updated = current.map(n => 
                    n.id === notificationId ? { ...n, isRead: true } : n
                );
                this.notifications$.next(updated);
                this.unreadCount$.next(updated.filter(n => !n.isRead).length);
            })
        );
    }
    
    markAllAsRead(): Observable<void> {
        return this.http.post<void>(
            `${environment.apiBaseUrl}/api/notifications/read-all`, 
            {}
        ).pipe(
            tap(() => {
                const updated = this.notifications$.value.map(n => ({ ...n, isRead: true }));
                this.notifications$.next(updated);
                this.unreadCount$.next(0);
            })
        );
    }
}
```

### 8.2. Composant panneau de notifications

**Fichier** : `Front/src/app/layout/app.topbar.component.ts` (améliorer existant)

```typescript
export class AppTopBarComponent implements OnInit {
    notifications: WorkflowNotification[] = [];
    unreadCount = 0;
    showNotificationsPanel = false;
    
    constructor(
        private notificationHub: NotificationHubService,
        private router: Router
    ) {}
    
    ngOnInit(): void {
        this.notificationHub.getNotifications()
            .subscribe(notifications => {
                this.notifications = notifications.slice(0, 10); // 10 dernières
            });
        
        this.notificationHub.getUnreadCount()
            .subscribe(count => {
                this.unreadCount = count;
            });
    }
    
    toggleNotificationsPanel(): void {
        this.showNotificationsPanel = !this.showNotificationsPanel;
    }
    
    onNotificationClick(notification: WorkflowNotification): void {
        // Marquer comme lue
        this.notificationHub.markAsRead(notification.id).subscribe();
        
        // Naviguer vers l'URL
        this.router.navigate([notification.actionUrl]);
        this.showNotificationsPanel = false;
    }
    
    markAllAsRead(): void {
        this.notificationHub.markAllAsRead().subscribe();
    }
}
```

**Template** : `app.topbar.component.html`

```html
<!-- Icône cloche avec badge -->
<div class="notification-bell" (click)="toggleNotificationsPanel()">
    <i class="pi pi-bell"></i>
    <span class="badge-count" *ngIf="unreadCount > 0">{{ unreadCount }}</span>
</div>

<!-- Panneau déroulant -->
<div class="notifications-panel" *ngIf="showNotificationsPanel">
    <div class="panel-header">
        <h3>Notifications</h3>
        <button (click)="markAllAsRead()" *ngIf="unreadCount > 0">
            Tout marquer comme lu
        </button>
    </div>
    
    <div class="notifications-list">
        <div 
            class="notification-item"
            *ngFor="let notif of notifications"
            [class.unread]="!notif.isRead"
            (click)="onNotificationClick(notif)">
            
            <div class="notif-icon" [class]="'icon-' + notif.type">
                <i [class]="getNotificationIcon(notif.type)"></i>
            </div>
            
            <div class="notif-content">
                <h4>{{ notif.title }}</h4>
                <p>{{ notif.message }}</p>
                <span class="notif-time">{{ notif.createdAt | relativeTime }}</span>
            </div>
            
            <div class="notif-indicator" *ngIf="!notif.isRead">
                <span class="dot"></span>
            </div>
        </div>
    </div>
    
    <div class="panel-footer">
        <a routerLink="/notifications">Voir toutes les notifications</a>
    </div>
</div>
```

### 8.3. Backend : Création des notifications

**Fichier** : `Backend/Workflow/WorkflowStore.cs`

```csharp
private void CreateNotificationsForRole(int planningId, string role, NotificationType type, string message)
{
    // Récupérer tous les utilisateurs avec ce rôle
    var users = _userService.GetUsersByRole(role);
    
    foreach (var user in users)
    {
        var notification = new WorkflowNotification
        {
            Id = Guid.NewGuid().ToString(),
            Type = type,
            UserId = user.Id,
            PlanningId = planningId,
            Message = message,
            IsRead = false,
            CreatedAt = DateTime.UtcNow,
            ActionUrl = $"/workflow/validation/{planningId}"
        };
        
        _notifications.Add(notification);
        
        // Envoyer email si configuré
        if (user.EmailNotificationsEnabled)
        {
            _emailService.SendNotification(user.Email, notification);
        }
    }
}
```

---

## 9. Plan d'implémentation par étapes

### PHASE 1 : Fondations (1-2 jours)

#### Étape 1.1 : Modifier les modèles
- [ ] Ajouter les champs workflow dans `PlanningData`
- [ ] Créer les DTOs backend nécessaires
- [ ] Tester la compilation

#### Étape 1.2 : Endpoints backend
- [ ] Implémenter `/api/workflow/plannings/{id}/soumettre`
- [ ] Implémenter `/api/workflow/plannings/mes-soumissions`
- [ ] Tester les endpoints avec Postman/curl

#### Étape 1.3 : Service Planning
- [ ] Ajouter `submitPlanningToWorkflow()` dans `PlanningService`
- [ ] Ajouter `canSubmitPlanning()` dans `PlanningService`
- [ ] Tester les méthodes unitairement

### PHASE 2 : Interface Planning (2-3 jours)

#### Étape 2.1 : Toolbar
- [ ] Ajouter le badge de statut
- [ ] Ajouter le bouton "Soumettre"
- [ ] Ajouter le bouton "Versions"

#### Étape 2.2 : Page Planning
- [ ] Réécrire `submitForValidation()`
- [ ] Implémenter la vérification `canSubmit`
- [ ] Tester la soumission end-to-end

#### Étape 2.3 : Modale de version
- [ ] Créer `NewVersionModalComponent`
- [ ] Intégrer la modale dans Planning Page
- [ ] Tester la création de versions

### PHASE 3 : Module Workflow (2-3 jours)

#### Étape 3.1 : Page "Mes Soumissions"
- [ ] Créer le composant
- [ ] Créer le template
- [ ] Ajouter la route

#### Étape 3.2 : Validation Inbox
- [ ] Vérifier le filtrage par rôle
- [ ] Vérifier la pagination
- [ ] Tester les actions

#### Étape 3.3 : Validation Détail
- [ ] Ajouter le bouton "Validation finale" pour Super Admin
- [ ] Vérifier les permissions
- [ ] Tester toutes les actions

### PHASE 4 : Notifications (1-2 jours)

#### Étape 4.1 : Backend
- [ ] Créer la table/store des notifications
- [ ] Implémenter les endpoints `/api/notifications`
- [ ] Créer les notifications lors des actions workflow

#### Étape 4.2 : Frontend
- [ ] Améliorer `NotificationHubService`
- [ ] Intégrer le panneau dans le Topbar
- [ ] Créer la page "Toutes les notifications"

### PHASE 5 : Sécurité et Tests (2-3 jours)

#### Étape 5.1 : Sécurité
- [ ] Vérifier tous les guards
- [ ] Implémenter les validations backend
- [ ] Tester les tentatives d'accès non autorisées

#### Étape 5.2 : Tests
- [ ] Tests unitaires des services
- [ ] Tests d'intégration du workflow
- [ ] Tests end-to-end complets

### PHASE 6 : Documentation et Formation (1 jour)

- [ ] Documenter l'architecture
- [ ] Créer des guides utilisateur par rôle
- [ ] Former l'équipe

**TOTAL : 10-15 jours de développement**

---

## 10. Tests à effectuer

### Test 1 : Soumission basique

```
✓ Chef de Service crée un planning
✓ Ajoute des affectations
✓ Clique sur "Soumettre pour validation"
✓ Voit une notification de succès
✓ Est redirigé vers "Mes soumissions"
✓ Le planning apparaît avec statut "En attente N+1"
```

### Test 2 : Validation N+1

```
✓ Responsable de service ouvre l'inbox
✓ Voit le planning soumis
✓ Clique pour voir les détails
✓ Approuve le planning
✓ Le planning passe en "En attente N+2"
✓ Le créateur reçoit une notification
```

### Test 3 : Rejet

```
✓ Validateur rejette avec motif
✓ Créateur reçoit notification
✓ Créateur modifie le planning
✓ Créateur re-soumet
✓ Le workflow repart à zéro
```

### Test 4 : Validation finale

```
✓ Planning arrive à la dernière étape
✓ Super Admin voit section "Validation finale"
✓ Super Admin valide définitivement
✓ Statut passe à "Validé"
✓ Tous les acteurs sont notifiés
```

### Test 5 : Modification planning validé

```
✓ Planning est validé
✓ Utilisateur tente de modifier
✓ Modale "Nouvelle version" s'ouvre automatiquement
✓ Utilisateur choisit impact "majeure"
✓ Nouvelle version créée
✓ Planning repart en validation N+1
```

### Test 6 : Sécurité

```
✓ Staff ne peut pas voir l'inbox → Accès refusé
✓ Chef Service A ne peut pas valider planning Service B → Accès refusé
✓ Utilisateur non-connecté redirigé vers login
✓ Tentative d'approbation hors tour → Erreur 403
```

### Test 7 : Notifications

```
✓ Notification apparaît dans la cloche
✓ Badge affiche le bon nombre
✓ Clic sur notification redirige vers la bonne page
✓ Marquer comme lu fonctionne
✓ Marquer tout comme lu fonctionne
```

---

## 📝 Checklist finale

### Backend
- [ ] Tous les endpoints implémentés
- [ ] Validations de sécurité en place
- [ ] Notifications créées aux bons moments
- [ ] Historique complet enregistré
- [ ] Gestion des versions fonctionnelle

### Frontend - Planning
- [ ] Badge de statut affiché
- [ ] Bouton "Soumettre" conditionnel
- [ ] Vérifications avant soumission
- [ ] Modale de version fonctionnelle
- [ ] Redirection après soumission

### Frontend - Workflow
- [ ] Inbox filtrée par rôle
- [ ] Détail avec toutes les actions
- [ ] "Mes soumissions" fonctionnelle
- [ ] Dashboard Admin complet
- [ ] Validation finale Super Admin

### Sécurité
- [ ] Guards sur toutes les routes
- [ ] Périmètres respectés
- [ ] Validations backend
- [ ] Logs d'audit

### Notifications
- [ ] Panneau dans topbar
- [ ] Notifications créées
- [ ] Redirection fonctionnelle
- [ ] Badge mis à jour

### Tests
- [ ] Tests unitaires
- [ ] Tests d'intégration
- [ ] Tests end-to-end
- [ ] Tests de sécurité

---

## 🎯 Résumé des fichiers à modifier/créer

### À modifier
1. `Front/src/app/demo/api/planning.models.ts` - Ajouter champs workflow
2. `Front/src/app/demo/service/planning.service.ts` - Ajouter méthodes workflow
3. `Front/src/app/demo/components/pages/planning/planning-page.component.ts` - Réécrire submitForValidation
4. `Front/src/app/demo/components/pages/planning/planning-toolbar.component.ts` - Ajouter props/outputs
5. `Front/src/app/demo/components/pages/planning/planning-toolbar.component.html` - Ajouter UI
6. `Backend/Workflow/Models.cs` - Ajouter DTOs
7. `Backend/Workflow/WorkflowStore.cs` - Ajouter méthodes
8. `Backend/Program.cs` - Ajouter endpoints
9. `Front/src/app/demo/service/notification-hub.service.ts` - Améliorer
10. `Front/src/app/layout/app.topbar.component.ts` - Améliorer
11. `Front/src/app/features/workflow/workflow.module.ts` - Ajouter routes

### À créer
1. `Front/src/app/features/workflow/components/mes-soumissions/` - Composant complet
2. `Front/src/app/features/workflow/components/new-version-modal/` - Composant modale
3. `Front/src/app/features/workflow/components/validation-finale/` - Composant Super Admin
4. `Front/src/app/features/workflow/guards/submission.guard.ts` - Guard
5. Tests unitaires et d'intégration

---

**🎉 Fin du guide d'intégration**

Ce document constitue votre feuille de route complète pour intégrer les modules Planning et Workflow. Suivez les phases dans l'ordre, testez à chaque étape, et n'hésitez pas à adapter selon vos besoins spécifiques.
