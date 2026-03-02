import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, Subject, forkJoin, map, of, takeUntil } from 'rxjs';
import { Assignment, Conflict, DragPlanningItem, DropTargetCell, Personnel, PlanningData, PlanningPoste, PlanningStats, PlanningVersion, ShiftType } from 'src/app/demo/api/planning.models';
import { CurrentServiceService, MedicalService } from 'src/app/demo/service/current-service.service';
import { DragDropService } from 'src/app/demo/service/drag-drop.service';
import { PlanningNotificationService, PlanningToast } from 'src/app/demo/service/planning-notification.service';
import { PlanningOverviewRow, PlanningService } from 'src/app/demo/service/planning.service';
import { Poste, PosteService, ServiceOption } from 'src/app/demo/service/poste.service';
import { RuleValidationService } from 'src/app/demo/service/rule-validation.service';
import { StaffService } from 'src/app/demo/service/staff.service';
import { AuthService } from 'src/app/demo/service/auth.service';
import { PerimeterService } from 'src/app/demo/service/perimeter.service';

@Component({
    selector: 'app-planning-page',
    templateUrl: './planning-page.component.html',
    styleUrls: ['./planning-page.component.css']
})
export class PlanningPageComponent implements OnInit, OnDestroy {
    private static readonly POSTE_CATALOG_STORAGE_KEY = 'planning_postes_catalogue';

    currentService: MedicalService | null = null;
    availableServices: MedicalService[] = [];
    planningData: PlanningData | null = null;
    allDaysPlanning: Assignment[] = [];
    loading = false;
    postesCatalog: PlanningPoste[] = [];
    planningOverviewRows: PlanningOverviewRow[] = [];
    loadingOverview = false;

    weekStart = this.toMonday(new Date());
    weekEnd = this.toSunday(this.weekStart);
    periodStart = new Date(this.weekStart);
    periodEnd = new Date(this.weekEnd);
    weekLabel = '';
    weekDays: string[] = [];
    dayDates: Date[] = [];

    periodMode: 'semaine' | 'mois' | 'personnalisee' = 'semaine';
    periodStartInput = this.toInputDate(this.weekStart);
    monthInput = this.toInputMonth(new Date());
    customStartInput = this.toInputDate(this.weekStart);
    customEndInput = this.toInputDate(this.weekEnd);

    currentView: 'hebdomadaire' | 'journaliere' | 'mensuelle' = 'hebdomadaire';
    currentFilter: 'all' | 'medecin' | 'infirmier' | 'vacant' = 'all';
    selectedTeam = 'all';
    memberSearch = '';
    selectedPosteType: 'all' | ShiftType = 'all';
    showMembersOnLeave = true;
    servicesFallbackActive = false;
    postesFallbackActive = false;

    selectionMode = false;
    selectedCellKeys = new Set<string>();
    private isSelecting = false;

    contextMenuVisible = false;
    contextMenuX = 0;
    contextMenuY = 0;
    contextCell: { personnelId: string; day: number } | null = null;

    assignmentDialogOpen = false;
    assignmentDialogCell: { personnelId: string; day: number } | null = null;
    assignmentDialogPosteId = '';
    selectedPosteForQuickFill: PlanningPoste | null = null;
    cursorPreviewX = 0;
    cursorPreviewY = 0;

    versionHistory: PlanningVersion[] = [];
    currentVersion = 'v1';
    lastSavedAt: Date | null = null;

    toasts: PlanningToast[] = [];
    stats: PlanningStats = { occupancyRate: 0, coveredPosts: 0, totalPosts: 0, conflicts: 0 };

    private undoStack: Assignment[][] = [];
    private redoStack: Assignment[][] = [];
    private hasShownPostesFallbackToast = false;
    private hasShownServicesFallbackToast = false;
    private readonly destroy$ = new Subject<void>();

    constructor(
        private readonly router: Router,
        private readonly currentServiceService: CurrentServiceService,
        private readonly planningService: PlanningService,
        private readonly dragDropService: DragDropService,
        private readonly ruleValidationService: RuleValidationService,
        private readonly planningNotificationService: PlanningNotificationService,
        private readonly posteService: PosteService,
        private readonly staffService: StaffService,
        private readonly authService: AuthService,
        private readonly perimeterService: PerimeterService
    ) {}

    canAccessServiceDropdown(): boolean {
        const userContext = this.authService.getCurrentUser();
        if (!userContext?.roleNormalized) return false;
        
        // Only super-admin, admin-gta, and validateur-rh can change service
        const allowedRoles = ['super-admin', 'admin-gta', 'validateur-rh'];
        return allowedRoles.includes(userContext.roleNormalized);
    }

    getConnectedUserService(): string {
        const userContext = this.authService.getCurrentUser();
        return userContext?.serviceNom || 'Non assigné';
    }

    getConnectedUserName(): string {
        const userContext = this.authService.getCurrentUser();
        return userContext?.nomComplet || 'Utilisateur';
    }

    ngOnInit(): void {
        this.refreshWeekLabels();

        this.currentServiceService.services$
            .pipe(takeUntil(this.destroy$))
            .subscribe(services => {
                this.availableServices = services.filter(service => service.id !== 'all');
            });

        this.currentServiceService.servicesFromApi$
            .pipe(takeUntil(this.destroy$))
            .subscribe(fromApi => {
                this.servicesFallbackActive = !fromApi;
                if (!fromApi && !this.hasShownServicesFallbackToast) {
                    this.hasShownServicesFallbackToast = true;
                    this.planningNotificationService.showWarning('Services chargés en mode local (API indisponible).');
                }
                if (fromApi) {
                    this.hasShownServicesFallbackToast = false;
                }
            });

        this.currentServiceService.currentService$
            .pipe(takeUntil(this.destroy$))
            .subscribe(service => {
                this.currentService = service;
                this.loadPlanning();
            });

        this.planningService.currentPlanning$
            .pipe(takeUntil(this.destroy$))
            .subscribe(planning => {
                if (!planning) {
                    return;
                }
                this.allDaysPlanning = planning.assignments.map(item => ({ ...item }));
                this.planningData = planning;
                this.stats = this.planningService.getStats(planning);
                this.lastSavedAt = new Date();
            });

        this.planningNotificationService.toasts$
            .pipe(takeUntil(this.destroy$))
            .subscribe(toasts => {
                this.toasts = toasts;
            });
    }

    loadPlanning(): void {
        if (!this.currentService) {
            return;
        }

        this.loading = true;

        // Obtenir le contexte utilisateur et calculer le filtre de périmètre
        const userContext = this.authService.getCurrentUser();
        const filter = this.perimeterService.getPerimeterFilter(userContext);
        console.log('🔐 Planning - Filtre de périmètre appliqué:', filter);

        this.planningService.getPlanningWithPerimeter(filter, this.currentService.id, this.currentService.name, this.periodStart, this.periodEnd)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: () => {
                    this.loadPersonnelFromService();
                    this.loadPostesCatalog();
                    this.loadPlanningOverview();
                    this.loadVersionHistory();
                    this.selectionMode = false;
                    this.selectedCellKeys.clear();
                    this.loading = false;
                },
                error: () => {
                    this.loading = false;
                    this.planningNotificationService.showError('Impossible de charger le planning du service.');
                }
            });
    }

    get filteredPersonnel() {
        if (!this.planningData) {
            return [];
        }

        const realUsers = this.planningData.personnel.filter(person => person.category !== 'vacant');
        const searchValue = this.memberSearch.trim().toLowerCase();

        return realUsers.filter(person => {
            const matchFilter = this.currentFilter === 'all' || person.category === this.currentFilter;
            const matchLeave = this.showMembersOnLeave || person.status !== 'conges';
            const matchTeam = this.selectedTeam === 'all' || person.specialty.toLowerCase() === this.selectedTeam.toLowerCase();
            const matchSearch = !searchValue || `${person.prenom} ${person.nom} ${person.role} ${person.specialty}`.toLowerCase().includes(searchValue);
            return matchFilter && matchLeave && matchTeam && matchSearch;
        });
    }

    get teamOptions(): string[] {
        if (!this.planningData) {
            return [];
        }

        return Array.from(new Set(this.planningData.personnel.map(item => item.specialty).filter(Boolean))).sort();
    }

    get filteredPostesCatalog(): PlanningPoste[] {
        if (this.selectedPosteType === 'all') {
            return this.postesCatalog;
        }
        return this.postesCatalog.filter(item => item.type === this.selectedPosteType);
    }

    get selectedCellsCount(): number {
        return this.selectedCellKeys.size;
    }

    get totalAssignments(): number {
        return this.allDaysPlanning.length;
    }

    get totalSlots(): number {
        return this.filteredPersonnel.length * this.weekDays.length;
    }

    get unfilledPosts(): number {
        return Math.max(this.totalSlots - this.visibleAssignments.length, 0);
    }

    get completionRate(): number {
        if (this.totalSlots === 0) {
            return 0;
        }
        return Math.round((this.visibleAssignments.length / this.totalSlots) * 100);
    }

    get visibleAssignments(): Assignment[] {
        if (this.periodMode !== 'mois' || this.currentView === 'mensuelle') {
            return this.allDaysPlanning;
        }

        const startOffset = this.getVisibleDayOffset();
        const length = this.currentView === 'journaliere' ? 1 : 7;
        const endOffset = startOffset + length - 1;

        return this.allDaysPlanning
            .filter(item => item.day >= startOffset && item.day <= endOffset)
            .map(item => ({ ...item, day: item.day - startOffset }));
    }

    get visibleConflicts(): Conflict[] {
        const conflicts = this.planningData?.conflicts || [];
        if (this.periodMode !== 'mois' || this.currentView === 'mensuelle') {
            return conflicts;
        }

        const startOffset = this.getVisibleDayOffset();
        const length = this.currentView === 'journaliere' ? 1 : 7;
        const endOffset = startOffset + length - 1;

        return conflicts
            .filter(item => item.day === undefined || (item.day >= startOffset && item.day <= endOffset))
            .map(item => item.day === undefined ? item : ({ ...item, day: item.day - startOffset }));
    }

    get currentVersionDateLabel(): string {
        if (!this.versionHistory.length) {
            return '-';
        }
        return this.versionHistory[0].createdAt.toLocaleString('fr-FR');
    }

    onCellDropped(event: { dragData: DragPlanningItem; targetData: DropTargetCell }): void {
        if (!this.planningData) {
            return;
        }

        const absoluteDay = this.toAbsoluteDay(event.targetData.day);

        const existingTargetAssignment = this.getAssignmentAtCell(event.targetData.personnelId, event.targetData.day);
        const candidateAssignmentId = existingTargetAssignment?.id || event.dragData.assignmentId || `${event.targetData.personnelId}-${absoluteDay}`;

        const validation = this.ruleValidationService.validateAssignment(
            {
                id: candidateAssignmentId,
                personnelId: event.targetData.personnelId,
                day: absoluteDay,
                shiftType: event.dragData.shiftType
            },
            { ...this.planningData, assignments: this.allDaysPlanning }
        );

        if (!validation.valid) {
            this.planningNotificationService.showError(validation.violations[0]);
            return;
        }

        this.pushUndoState();
        this.loading = true;

        const save = () => {
            const shiftType: ShiftType = event.dragData.shiftType;
            const assignment: Assignment = {
                id: candidateAssignmentId,
                personnelId: event.targetData.personnelId,
                day: absoluteDay,
                shiftType,
                posteId: event.dragData.posteId,
                posteLabel: event.dragData.posteLabel,
                startTime: event.dragData.startTime,
                endTime: event.dragData.endTime,
                note: undefined
            };

            this.planningService.saveAssignment(this.planningData!.id, assignment)
                .pipe(takeUntil(this.destroy$))
                .subscribe(() => {
                    this.loading = false;
                    this.redoStack = [];
                    const replaced = !!existingTargetAssignment && existingTargetAssignment.id !== event.dragData.assignmentId;
                    this.planningNotificationService.showSuccess(
                        `${replaced ? 'Affectation remplacée' : 'Affectation enregistrée'} (${assignment.posteLabel || assignment.shiftType} - J${assignment.day + 1}).`
                    );

                    if (assignment.shiftType === 'garde') {
                        this.applyAutomaticRestAfterGuard(assignment);
                    }
                });
        };

        if (
            event.dragData.source === 'planning' &&
            event.dragData.assignmentId &&
            event.dragData.assignmentId !== candidateAssignmentId
        ) {
            this.planningService.deleteAssignment(this.planningData.id, event.dragData.assignmentId)
                .pipe(takeUntil(this.destroy$))
                .subscribe(() => save());
            return;
        }

        save();
    }

    applyPeriod(): void {
        if (this.periodMode === 'semaine') {
            const selected = this.periodStartInput ? new Date(this.periodStartInput) : new Date();
            this.periodStart = this.toMonday(selected);
            this.periodEnd = this.toSunday(this.periodStart);
            this.weekStart = new Date(this.periodStart);
        } else if (this.periodMode === 'mois') {
            const monthDate = this.monthInput ? new Date(this.monthInput) : new Date();
            const source = Number.isNaN(monthDate.getTime()) ? new Date() : monthDate;
            this.periodStart = new Date(source.getFullYear(), source.getMonth(), 1);
            this.periodEnd = new Date(source.getFullYear(), source.getMonth() + 1, 0);
            this.weekStart = new Date(this.periodStart);
        } else {
            const start = this.customStartInput ? new Date(this.customStartInput) : new Date();
            const end = this.customEndInput ? new Date(this.customEndInput) : start;
            this.periodStart = new Date(start);
            this.periodEnd = end < start ? new Date(start) : new Date(end);
            this.weekStart = new Date(this.periodStart);
        }

        this.refreshWeekLabels();
        this.loadPlanning();
    }

    resetAdvancedFilters(): void {
        this.currentFilter = 'all';
        this.selectedTeam = 'all';
        this.memberSearch = '';
        this.selectedPosteType = 'all';
        this.showMembersOnLeave = true;
    }

    onMemberSearchChanged(value: string): void {
        this.memberSearch = value || '';
    }

    onCellClicked(event: { personnelId: string; day: number }): void {
        // If a poste is selected, apply it directly to the empty cell
        if (this.selectedPosteForQuickFill) {
            const dragData: DragPlanningItem = {
                source: 'list',
                posteId: this.selectedPosteForQuickFill.id,
                posteLabel: `${this.selectedPosteForQuickFill.nom} (${this.selectedPosteForQuickFill.heureDebut} - ${this.selectedPosteForQuickFill.heureFin})`,
                shiftType: this.selectedPosteForQuickFill.type,
                startTime: this.selectedPosteForQuickFill.heureDebut,
                endTime: this.selectedPosteForQuickFill.heureFin
            };

            this.onCellDropped({
                dragData,
                targetData: event
            });
            return;
        }

        // Otherwise, open the assignment dialog for manual selection
        this.assignmentDialogCell = event;
        this.assignmentDialogPosteId = '';
        this.assignmentDialogOpen = true;
        this.hideContextMenu();
    }

    onPosteSelectionChanged(poste: PlanningPoste | null): void {
        this.selectedPosteForQuickFill = poste;
    }

    onCellContextMenu(event: { personnelId: string; day: number; event: MouseEvent }): void {
        this.contextCell = { personnelId: event.personnelId, day: event.day };
        this.contextMenuX = event.event.clientX;
        this.contextMenuY = event.event.clientY;
        this.contextMenuVisible = true;
    }

    hideContextMenu(): void {
        this.contextMenuVisible = false;
        this.contextCell = null;
    }

    onSelectionStart(event: { personnelId: string; day: number }): void {
        if (!this.selectionMode) {
            return;
        }

        this.isSelecting = true;
        this.selectedCellKeys.add(this.toCellKey(event.personnelId, event.day));
    }

    onSelectionEnter(event: { personnelId: string; day: number }): void {
        if (!this.selectionMode || !this.isSelecting) {
            return;
        }

        this.selectedCellKeys.add(this.toCellKey(event.personnelId, event.day));
    }

    onSelectionEnd(): void {
        this.isSelecting = false;
    }

    clearSelection(): void {
        this.selectedCellKeys.clear();
        this.selectionMode = false;
    }

    applyPosteToSelectedCells(posteId: string): void {
        if (!this.planningData || !posteId || this.selectedCellKeys.size === 0) {
            return;
        }

        const poste = this.postesCatalog.find(item => item.id === posteId);
        if (!poste) {
            return;
        }

        const dragData: DragPlanningItem = {
            source: 'list',
            posteId: poste.id,
            posteLabel: `${poste.nom} (${poste.heureDebut} - ${poste.heureFin})`,
            shiftType: poste.type,
            startTime: poste.heureDebut,
            endTime: poste.heureFin
        };

        for (const key of this.selectedCellKeys) {
            const [personnelId, dayRaw] = key.split('::');
            const day = Number(dayRaw);
            this.onCellDropped({
                dragData,
                targetData: { personnelId, day }
            });
        }

        this.planningNotificationService.showSuccess(`Affectation multiple effectuée (${this.selectedCellKeys.size} cellule(s)).`);
    }

    applyDialogAssignment(): void {
        if (!this.assignmentDialogCell || !this.assignmentDialogPosteId) {
            return;
        }

        const poste = this.postesCatalog.find(item => item.id === this.assignmentDialogPosteId);
        if (!poste) {
            return;
        }

        this.onCellDropped({
            dragData: {
                source: 'list',
                posteId: poste.id,
                posteLabel: `${poste.nom} (${poste.heureDebut} - ${poste.heureFin})`,
                shiftType: poste.type,
                startTime: poste.heureDebut,
                endTime: poste.heureFin
            },
            targetData: { ...this.assignmentDialogCell }
        });

        this.assignmentDialogOpen = false;
    }

    closeAssignmentDialog(): void {
        this.assignmentDialogOpen = false;
        this.assignmentDialogCell = null;
        this.assignmentDialogPosteId = '';
    }

    editContextAssignment(): void {
        if (!this.contextCell) {
            return;
        }

        this.assignmentDialogCell = { ...this.contextCell };
        this.assignmentDialogOpen = true;
        this.hideContextMenu();
    }

    clearContextAssignment(): void {
        if (!this.planningData || !this.contextCell) {
            return;
        }

        const assignment = this.getAssignmentAtCell(this.contextCell.personnelId, this.contextCell.day);
        if (!assignment) {
            this.hideContextMenu();
            return;
        }

        this.planningService.deleteAssignment(this.planningData.id, assignment.id)
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => {
                this.planningNotificationService.showInfo('Affectation supprimée.');
                this.lastSavedAt = new Date();
                this.hideContextMenu();
            });
    }

    validateDrop = (drag: DragPlanningItem, target: DropTargetCell): boolean => {
        if (!this.planningData) {
            return false;
        }

        const absoluteDay = this.toAbsoluteDay(target.day);

        const existingTargetAssignment = this.getAssignmentAtCell(target.personnelId, target.day);
        const candidateAssignmentId = existingTargetAssignment?.id || drag.assignmentId || `${target.personnelId}-${absoluteDay}`;

        const result = this.ruleValidationService.validateAssignment(
            {
                id: candidateAssignmentId,
                personnelId: target.personnelId,
                day: absoluteDay,
                shiftType: drag.shiftType
            },
            { ...this.planningData, assignments: this.allDaysPlanning }
        );

        return result.valid;
    };

    validatePlanning(): void {
        if (!this.planningData) {
            return;
        }

        this.loading = true;
        this.propagateCurrentWeekAcrossSelectedPeriodIfNeeded()
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: generatedCount => {
                    if (generatedCount > 0) {
                        this.planningNotificationService.showInfo(`Propagation effectuée sur ${generatedCount} cellule(s).`);
                    }

                    this.planningService.validatePlanning(this.planningData!.id)
                        .pipe(takeUntil(this.destroy$))
                        .subscribe({
                            next: result => {
                                this.loading = false;
                                if (result.valid) {
                                    this.planningNotificationService.showSuccess('Planning validé avec succès.');
                                } else {
                                    this.planningNotificationService.showWarning(`Validation avec ${result.conflicts.length} conflit(s).`);
                                }
                            },
                            error: () => {
                                this.loading = false;
                                this.planningNotificationService.showError('Impossible de valider le planning.');
                            }
                        });
                },
                error: () => {
                    this.loading = false;
                    this.planningNotificationService.showError('Impossible de préparer le planning avant validation.');
                }
            });
    }

    export(format: 'pdf' | 'excel' | 'csv'): void {
        if (!this.planningData) {
            return;
        }

        this.loading = true;
        this.planningService.exportPlanning(this.planningData, format)
            .pipe(takeUntil(this.destroy$))
            .subscribe(message => {
                this.loading = false;
                this.planningNotificationService.showInfo(message);
                this.lastSavedAt = new Date();
            });
    }

    saveDraft(): void {
        if (!this.planningData) {
            return;
        }

        this.createVersion('Brouillon sauvegardé');
    }

    submitForValidation(): void {

        if (!this.planningData) {
            this.planningNotificationService.showError('Aucun planning sélectionné.');
            return;
        }

        // Vérification côté front : planning vide ou conflits
        if (!this.planningData.assignments || this.planningData.assignments.length === 0) {
            this.planningNotificationService.showError('Le planning est vide. Ajoutez des affectations avant de soumettre.');
            return;
        }
        if (this.planningData.conflicts && this.planningData.conflicts.length > 0) {
            this.planningNotificationService.showError('Le planning contient des conflits. Résolvez-les avant de soumettre.');
            return;
        }

        // Vérifier si le planning peut être soumis (logique existante)
        const submissionCheck = this.planningService.canSubmitPlanning(this.planningData.id);
        if (!submissionCheck.canSubmit) {
            this.planningNotificationService.showError(
                submissionCheck.reason || 'Impossible de soumettre le planning'
            );
            return;
        }

        // Récupérer les informations utilisateur
        const userContext = this.authService.getCurrentUser();
        if (!userContext) {
            this.planningNotificationService.showError('Utilisateur non authentifié');
            return;
        }

        const createdBy = userContext.nomComplet || 'Utilisateur';
        const createdById = userContext.id?.toString() || 'USER_001';

        // Propager les affectations si nécessaire
        this.loading = true;
        this.propagateCurrentWeekAcrossSelectedPeriodIfNeeded()
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: generatedCount => {
                    if (generatedCount > 0) {
                        this.planningNotificationService.showInfo(`Propagation effectuée sur ${generatedCount} cellule(s).`);
                    }

                    // Soumettre le planning au workflow
                    this.planningService.submitPlanningToWorkflow(
                        this.planningData!.id,
                        createdBy,
                        createdById
                    )
                    .pipe(takeUntil(this.destroy$))
                    .subscribe({
                        next: response => {
                            this.loading = false;
                            
                            if (response.success) {
                                this.planningNotificationService.showSuccess(
                                    'Planning soumis avec succès ! Les validateurs RH ont été notifiés.'
                                );
                                
                                // Créer une version
                                this.createVersion('Soumission pour validation');
                                
                                // Rediriger vers la page des soumissions
                                setTimeout(() => {
                                    this.router.navigate(['/workflow/mes-soumissions']);
                                }, 1500);
                            } else {
                                this.planningNotificationService.showError(
                                    response.message || 'Erreur lors de la soumission'
                                );
                            }
                        },
                        error: (err) => {
                            this.loading = false;
                            const errorMsg = err?.error?.message || err?.message || 'Erreur lors de la soumission';
                            this.planningNotificationService.showError(errorMsg);
                        }
                    });
                },
                error: () => {
                    this.loading = false;
                    this.planningNotificationService.showError('Impossible de préparer le planning avant soumission.');
                }
            });
    }

    openVersionHistory(): void {
        this.loadVersionHistory(true);
    }

    resolveConflict(conflictId: string): void {
        const target = this.planningData?.conflicts.find(item => item.id === conflictId);
        if (!target) {
            this.planningNotificationService.showInfo(`Conflit ${conflictId} sélectionné pour résolution.`);
            return;
        }

        const suggestion = target.suggestedFix || 'Réviser les affectations concernées.';
        this.planningNotificationService.showInfo(`Suggestion: ${suggestion}`);
    }

    previousWeek(): void {
        if (this.periodMode === 'mois') {
            if (this.currentView === 'mensuelle') {
                this.periodStart = new Date(this.periodStart.getFullYear(), this.periodStart.getMonth() - 1, 1);
                this.periodEnd = new Date(this.periodStart.getFullYear(), this.periodStart.getMonth() + 1, 0);
                this.weekStart = new Date(this.periodStart);
                this.refreshWeekLabels();
                this.loadPlanning();
                return;
            }

            const delta = this.currentView === 'journaliere' ? 1 : 7;
            const candidate = new Date(this.weekStart);
            candidate.setDate(candidate.getDate() - delta);
            this.weekStart = candidate < this.periodStart ? new Date(this.periodStart) : candidate;
            this.refreshWeekLabels();
            return;
        }

        const delta = this.currentView === 'journaliere' ? 1 : 7;
        const next = new Date(this.weekStart);
        next.setDate(next.getDate() - delta);
        this.weekStart = next;
        this.periodStart = new Date(this.weekStart);
        this.periodEnd = this.currentView === 'journaliere' ? new Date(this.weekStart) : this.toSunday(this.weekStart);
        this.refreshWeekLabels();
        this.loadPlanning();
    }

    nextWeek(): void {
        if (this.periodMode === 'mois') {
            if (this.currentView === 'mensuelle') {
                this.periodStart = new Date(this.periodStart.getFullYear(), this.periodStart.getMonth() + 1, 1);
                this.periodEnd = new Date(this.periodStart.getFullYear(), this.periodStart.getMonth() + 1, 0);
                this.weekStart = new Date(this.periodStart);
                this.refreshWeekLabels();
                this.loadPlanning();
                return;
            }

            const delta = this.currentView === 'journaliere' ? 1 : 7;
            const candidate = new Date(this.weekStart);
            candidate.setDate(candidate.getDate() + delta);
            const maxStart = new Date(this.periodEnd);
            const visibleLength = this.currentView === 'journaliere' ? 1 : 7;
            maxStart.setDate(maxStart.getDate() - (visibleLength - 1));
            this.weekStart = candidate > maxStart ? maxStart : candidate;
            if (this.weekStart < this.periodStart) {
                this.weekStart = new Date(this.periodStart);
            }
            this.refreshWeekLabels();
            return;
        }

        const delta = this.currentView === 'journaliere' ? 1 : 7;
        const next = new Date(this.weekStart);
        next.setDate(next.getDate() + delta);
        this.weekStart = next;
        this.periodStart = new Date(this.weekStart);
        this.periodEnd = this.currentView === 'journaliere' ? new Date(this.weekStart) : this.toSunday(this.weekStart);
        this.refreshWeekLabels();
        this.loadPlanning();
    }

    goToday(): void {
        const now = new Date();
        if (this.periodMode === 'mois') {
            if (now >= this.periodStart && now <= this.periodEnd) {
                this.weekStart = this.currentView === 'hebdomadaire' ? this.toMonday(now) : new Date(now);
            } else {
                this.weekStart = new Date(this.periodStart);
            }

            if (this.weekStart < this.periodStart) {
                this.weekStart = new Date(this.periodStart);
            }
            this.refreshWeekLabels();
            return;
        }

        this.weekStart = this.currentView === 'hebdomadaire' ? this.toMonday(now) : new Date(now);
        this.periodStart = new Date(this.weekStart);
        this.periodEnd = this.currentView === 'journaliere' ? new Date(this.weekStart) : this.toSunday(this.weekStart);
        this.refreshWeekLabels();
        this.loadPlanning();
    }

    onViewChanged(view: 'hebdomadaire' | 'journaliere' | 'mensuelle'): void {
        this.currentView = view;
        if (this.periodMode === 'mois') {
            this.weekStart = new Date(this.periodStart);
        }
        this.refreshWeekLabels();
    }

    onFilterChanged(filter: 'all' | 'medecin' | 'infirmier' | 'vacant'): void {
        this.currentFilter = filter;
    }

    onPeriodModeChanged(mode: 'semaine' | 'mois' | 'personnalisee'): void {
        this.periodMode = mode;
    }

    onServiceChanged(serviceId: string): void {
        if (!serviceId || serviceId === this.currentService?.id) {
            return;
        }

        this.currentServiceService.setCurrentService(serviceId);
    }

    dismissToast(id: string): void {
        this.planningNotificationService.dismiss(id);
    }

    @HostListener('window:keydown.control.z', ['$event'])
    onUndoShortcut(event: Event): void {
        const keyboardEvent = event as KeyboardEvent;
        keyboardEvent.preventDefault();
        this.undo();
    }

    @HostListener('window:keydown.control.y', ['$event'])
    onRedoShortcut(event: Event): void {
        const keyboardEvent = event as KeyboardEvent;
        keyboardEvent.preventDefault();
        this.redo();
    }

    @HostListener('window:click')
    onWindowClick(): void {
        this.hideContextMenu();
    }

    @HostListener('window:mouseup')
    onWindowMouseUp(): void {
        this.isSelecting = false;
    }

    @HostListener('window:mousemove', ['$event'])
    onWindowMouseMove(event: MouseEvent): void {
        this.cursorPreviewX = event.clientX + 14;
        this.cursorPreviewY = event.clientY + 14;
    }

    undo(): void {
        if (!this.planningData || this.undoStack.length === 0) {
            return;
        }

        const previous = this.undoStack.pop()!;
        this.redoStack.push(this.allDaysPlanning.map(item => ({ ...item })));
        this.planningService.replaceAssignments(this.planningData.id, previous, 'Annulation Ctrl+Z').subscribe();
        this.planningNotificationService.showInfo('Dernière action annulée.');
    }

    redo(): void {
        if (!this.planningData || this.redoStack.length === 0) {
            return;
        }

        const next = this.redoStack.pop()!;
        this.undoStack.push(this.allDaysPlanning.map(item => ({ ...item })));
        this.planningService.replaceAssignments(this.planningData.id, next, 'Rétablissement Ctrl+Y').subscribe();
        this.planningNotificationService.showInfo('Action rétablie.');
    }

    trackByToast(_: number, toast: PlanningToast): string {
        return toast.id;
    }

    private pushUndoState(): void {
        if (!this.planningData) {
            return;
        }
        this.undoStack.push(this.allDaysPlanning.map(item => ({ ...item })));
        if (this.undoStack.length > 30) {
            this.undoStack.shift();
        }
    }

    private refreshWeekLabels(): void {
        const daysCount = this.getPeriodLength();
        let periodEnd = new Date(this.weekStart);
        periodEnd.setDate(periodEnd.getDate() + daysCount - 1);
        if (this.periodMode === 'mois' && periodEnd > this.periodEnd) {
            periodEnd = new Date(this.periodEnd);
        }
        this.weekEnd = periodEnd;

        this.weekLabel = `Période: ${this.weekStart.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })} - ${periodEnd.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}`;

        this.dayDates = Array.from({ length: daysCount }).map((_, day) => {
            const current = new Date(this.weekStart);
            current.setDate(current.getDate() + day);
            return current;
        });

        this.weekDays = this.dayDates.map(current => {
            const dayName = current.toLocaleDateString('fr-FR', { weekday: 'short' });
            const dayNumber = current.toLocaleDateString('fr-FR', { day: '2-digit' });
            return `${dayName} ${dayNumber}`;
        });

        this.periodStartInput = this.toInputDate(this.periodStart);
        this.customStartInput = this.toInputDate(this.periodStart);
        this.customEndInput = this.toInputDate(this.periodEnd);
        this.monthInput = this.toInputMonth(this.periodStart);
    }

    private getAssignmentAtCell(personnelId: string, day: number): Assignment | undefined {
        return this.visibleAssignments.find(item => item.personnelId === personnelId && item.day === day);
    }

    private propagateCurrentWeekAcrossSelectedPeriodIfNeeded(): Observable<number> {
        if (!this.planningData) {
            return of(0);
        }

        if (this.periodMode === 'semaine') {
            return of(0);
        }

        const periodLength = this.getTotalPeriodLength();
        if (periodLength <= 7) {
            return of(0);
        }

        const existingByCell = new Set(
            this.allDaysPlanning.map(item => this.toCellKey(item.personnelId, item.day))
        );

        const firstWeekAssignments = this.allDaysPlanning
            .filter(item => item.day >= 0 && item.day < 7)
            .map(item => ({ ...item }));

        if (firstWeekAssignments.length === 0) {
            return of(0);
        }

        const generated: Assignment[] = [];

        for (const source of firstWeekAssignments) {
            for (let targetDay = source.day + 7; targetDay < periodLength; targetDay += 7) {
                const targetKey = this.toCellKey(source.personnelId, targetDay);
                if (existingByCell.has(targetKey)) {
                    continue;
                }

                const clone: Assignment = {
                    ...source,
                    id: `${source.id || `${source.personnelId}-${source.day}`}-d${targetDay}`,
                    day: targetDay,
                    createdAt: source.createdAt,
                    updatedAt: new Date()
                };

                generated.push(clone);
                existingByCell.add(targetKey);
            }
        }

        if (generated.length === 0) {
            return of(0);
        }

        const merged = [...this.allDaysPlanning, ...generated];
        return this.planningService.replaceAssignments(
            this.planningData.id,
            merged,
            `Propagation automatique sur ${periodLength} jours`
        ).pipe(map(() => generated.length));
    }

    private loadPersonnelFromService(): void {
        if (!this.currentService || !this.planningData) {
            return;
        }

        // Get user context and calculate perimeter filter
        const userContext = this.authService.getCurrentUser();
        const filter = this.perimeterService.getPerimeterFilter(userContext);
        console.log('🔐 Planning - loadPersonnelFromService - Filtre appliqué:', filter);

        // Use perimeter-filtered staff loading
        this.staffService.getAllWithPerimeter(filter)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (users) => {
                    const mapped = this.mapStaffToPersonnel(users || []);
                    let personnelToUse = mapped;
                    // Filtrage strict côté frontend pour chef de pôle (cast temporaire en any)
                    if (filter.filterType === 'pole' && filter.poleId) {
                        personnelToUse = (mapped as any[]).filter(user => {
                            if (user.poleId === filter.poleId) return true;
                            if (user.servicePoleId === filter.poleId) return true;
                            if (Array.isArray(user.affectations)) {
                                return user.affectations.some((aff: any) => aff.poleId === filter.poleId || aff.servicePoleId === filter.poleId);
                            }
                            return false;
                        });
                    } else if (filter.filterType === 'service') {
                        personnelToUse = this.filterPersonnelByService(mapped, this.currentService!);
                    }
                    this.planningService.replacePersonnel(
                        this.planningData!.id,
                        personnelToUse,
                        `Synchronisation personnel du service ${this.currentService!.name}`
                    ).subscribe();
                },
                error: () => {
                    this.planningNotificationService.showWarning('Impossible de charger les employés API, fallback utilisé.');
                }
            });
    }

    private applyAutomaticRestAfterGuard(guardAssignment: Assignment): void {
        if (!this.planningData) {
            return;
        }

        const nextDay = guardAssignment.day + 1;
        if (nextDay >= this.getTotalPeriodLength()) {
            return;
        }

        const alreadyAssigned = this.getAssignmentAtCell(guardAssignment.personnelId, nextDay);
        if (alreadyAssigned) {
            return;
        }

        const restAssignment: Assignment = {
            id: `${guardAssignment.personnelId}-${nextDay}-repos`,
            personnelId: guardAssignment.personnelId,
            day: nextDay,
            shiftType: 'conges',
            posteLabel: 'Repos'
        };

        this.planningService.saveAssignment(this.planningData.id, restAssignment)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: () => {
                    this.planningNotificationService.showInfo(`Repos ajouté automatiquement pour J${nextDay + 1}.`);
                },
                error: () => {
                    this.planningNotificationService.showWarning('Impossible d\'ajouter automatiquement le repos du lendemain.');
                }
            });
    }

    private filterUsersByServiceId(users: any[], serviceId: number): any[] {
        return users.filter(user => {
            const primaryServiceId = Number(
                user?.serviceId
                ?? user?.service?.id
                ?? user?.service_id
                ?? null
            );

            if (Number.isFinite(primaryServiceId) && primaryServiceId === serviceId) {
                return true;
            }

            const affectations = Array.isArray(user?.affectations) ? user.affectations : [];
            return affectations.some((aff: any) => {
                const affectationServiceId = Number(
                    aff?.serviceId
                    ?? aff?.service?.id
                    ?? aff?.service_id
                    ?? null
                );
                return Number.isFinite(affectationServiceId) && affectationServiceId === serviceId;
            });
        });
    }

    private loadPostesCatalog(): void {
        forkJoin({
            postes: this.posteService.getPostes(),
            services: this.posteService.getServices()
        })
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: ({ postes, services }) => {
                    const mapped = this.mapApiPostesToCatalog(postes || [], services || []);
                    this.postesCatalog = this.filterPostesForCurrentService(mapped);
                    this.postesFallbackActive = false;
                    this.hasShownPostesFallbackToast = false;
                },
                error: () => {
                    this.postesFallbackActive = true;
                    this.postesCatalog = this.loadPostesCatalogFromLocal();
                    if (!this.hasShownPostesFallbackToast) {
                        this.hasShownPostesFallbackToast = true;
                        this.planningNotificationService.showWarning('Postes chargés en mode local (API indisponible).');
                    }
                }
            });
    }

    private mapApiPostesToCatalog(postes: Poste[], services: ServiceOption[]): PlanningPoste[] {
        const serviceNameById = new Map<number, string>(services.map(service => [service.id, service.nom]));

        return postes
            .filter(poste => poste?.actif !== false)
            .map(poste => {
                const names = (poste.servicesAutorises || [])
                    .map(id => serviceNameById.get(id))
                    .filter((name): name is string => !!name);

                return {
                    id: String(poste.id ?? poste.code ?? poste.nom),
                    code: String(poste.code ?? poste.nom ?? 'POSTE'),
                    nom: String(poste.nom ?? 'Poste'),
                    type: this.normalizeShiftType(poste.type),
                    heureDebut: String(poste.heureDebut ?? '08:00'),
                    heureFin: String(poste.heureFin ?? '16:00'),
                    actif: poste.actif !== false,
                    serviceName: names.length > 0 ? names.join(', ') : undefined
                } as PlanningPoste;
            });
    }

    private filterPostesForCurrentService(postes: PlanningPoste[]): PlanningPoste[] {
        if (!this.currentService || this.currentService.id === 'all') {
            return postes;
        }

        const selectedName = this.currentService.name.toLowerCase();
        const filtered = postes.filter(item => !item.serviceName || item.serviceName.toLowerCase().includes(selectedName));
        return filtered.length > 0 ? filtered : postes;
    }

    private loadPostesCatalogFromLocal(): PlanningPoste[] {
        const raw = localStorage.getItem(PlanningPageComponent.POSTE_CATALOG_STORAGE_KEY);
        if (!raw) {
            return [
                { id: 'MATIN', code: 'MATIN', nom: 'Matin', type: 'jour', heureDebut: '07:00', heureFin: '14:00', actif: true },
                { id: 'APMIDI', code: 'APMIDI', nom: 'Après-midi', type: 'jour', heureDebut: '14:00', heureFin: '21:00', actif: true },
                { id: 'NUIT', code: 'NUIT', nom: 'Nuit', type: 'nuit', heureDebut: '21:00', heureFin: '07:00', actif: true }
            ];
        }

        try {
            const parsed = JSON.parse(raw) as any[];
            const mapped = parsed
                .filter(item => item?.actif !== false)
                .map(item => ({
                    id: String(item.id ?? item.code ?? item.nom),
                    code: String(item.code ?? item.nom ?? 'POSTE'),
                    nom: String(item.nom ?? 'Poste'),
                    type: this.normalizeShiftType(item.type),
                    heureDebut: String(item.heureDebut ?? '08:00'),
                    heureFin: String(item.heureFin ?? '16:00'),
                    actif: item.actif !== false,
                    serviceName: this.resolvePosteServiceName(item)
                } as PlanningPoste));

            return this.filterPostesForCurrentService(mapped);
        } catch {
            return [];
        }
    }

    private mapStaffToPersonnel(users: any[]): Personnel[] {
        return users.map((user, index) => {
            const personnel: any = {
                id: String(user.id ?? `staff-${index + 1}`),
                nom: String(user.nom ?? user.lastName ?? 'Utilisateur'),
                prenom: String(user.prenom ?? user.firstName ?? 'Sans prénom'),
                role: String(user.role ?? user.poste ?? 'Personnel'),
                specialty: String(user.specialite ?? user.specialty ?? 'Général'),
                category: this.resolveCategory(user),
                status: this.resolveStatus(user)
            };
            // Ajout des propriétés nécessaires pour le filtrage strict
            if (user.poleId !== undefined) personnel.poleId = user.poleId;
            if (user.pole_id !== undefined) personnel.poleId = user.pole_id;
            if (user.serviceId !== undefined) personnel.serviceId = user.serviceId;
            if (user.service_id !== undefined) personnel.serviceId = user.service_id;
            if (user.affectations !== undefined) personnel.affectations = user.affectations;
            if (user.service && user.service.poleId !== undefined) personnel.servicePoleId = user.service.poleId;
            return personnel;
        });
    }

    private filterPersonnelByService(personnel: Personnel[], service: MedicalService): Personnel[] {
        if (service.id === 'all') {
            return personnel;
        }

        const numericServiceId = Number(service.id);
        if (Number.isFinite(numericServiceId) && numericServiceId > 0) {
            return personnel;
        }

        const normalizedService = service.name.toLowerCase();
        return personnel.filter(item => {
            const text = `${item.role} ${item.specialty}`.toLowerCase();
            return text.includes(normalizedService);
        });
    }

    private resolveCategory(user: any): Personnel['category'] {
        const raw = String(user.category ?? user.type ?? user.role ?? '').toLowerCase();
        if (raw.includes('médecin') || raw.includes('medecin') || raw.includes('doctor')) {
            return 'medecin';
        }
        if (raw.includes('infirm')) {
            return 'infirmier';
        }
        return 'autre';
    }

    private resolveStatus(user: any): Personnel['status'] {
        const raw = String(user.status ?? user.etat ?? '').toLowerCase();
        if (raw.includes('conge')) {
            return 'conges';
        }
        if (raw.includes('formation')) {
            return 'formation';
        }
        if (raw.includes('indispo')) {
            return 'indisponible';
        }
        return 'disponible';
    }

    private normalizeShiftType(rawType: any): ShiftType {
        const value = String(rawType ?? '').toLowerCase();
        if (value.includes('nuit')) {
            return 'nuit';
        }
        if (value.includes('garde')) {
            return 'garde';
        }
        if (value.includes('astreinte')) {
            return 'astreinte';
        }
        if (value.includes('conge')) {
            return 'conges';
        }
        if (value.includes('formation')) {
            return 'formation';
        }
        return 'jour';
    }

    private resolvePosteServiceName(item: any): string | undefined {
        if (item.serviceName) {
            return String(item.serviceName);
        }

        if (Array.isArray(item.servicesAutorises) && item.servicesAutorises.length > 0) {
            const first = item.servicesAutorises[0];
            if (typeof first === 'string') {
                return first;
            }
            if (first?.nom) {
                return String(first.nom);
            }
        }

        return undefined;
    }

    private toMonday(date: Date): Date {
        const monday = new Date(date);
        const day = monday.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        monday.setDate(monday.getDate() + diff);
        monday.setHours(0, 0, 0, 0);
        return monday;
    }

    private toSunday(date: Date): Date {
        const sunday = new Date(this.toMonday(date));
        sunday.setDate(sunday.getDate() + 6);
        sunday.setHours(23, 59, 59, 999);
        return sunday;
    }

    private toInputDate(date: Date): string {
        return date.toISOString().split('T')[0];
    }

    private toInputMonth(date: Date): string {
        const month = `${date.getMonth() + 1}`.padStart(2, '0');
        return `${date.getFullYear()}-${month}-01`;
    }

    private getPeriodLength(): number {
        if (this.periodMode === 'mois') {
            if (this.currentView === 'journaliere') {
                return 1;
            }

            if (this.currentView === 'hebdomadaire') {
                return 7;
            }

            return this.getTotalPeriodLength();
        }

        if (this.currentView === 'journaliere') {
            return 1;
        }

        if (this.currentView === 'hebdomadaire') {
            return 7;
        }

        if (this.currentView === 'mensuelle') {
            const start = new Date(this.weekStart.getFullYear(), this.weekStart.getMonth(), 1);
            const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
            return end.getDate();
        }

        if (this.periodMode === 'semaine') {
            return 7;
        }

        const start = this.customStartInput ? new Date(this.customStartInput) : this.weekStart;
        const end = this.customEndInput ? new Date(this.customEndInput) : this.weekEnd;
        const diff = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
        return Math.min(Math.max(diff, 1), 62);
    }

    private getVisibleDayOffset(): number {
        if (this.periodMode !== 'mois' || this.currentView === 'mensuelle') {
            return 0;
        }

        const offset = Math.floor((this.weekStart.getTime() - this.periodStart.getTime()) / 86400000);
        return Math.max(offset, 0);
    }

    private toAbsoluteDay(localDay: number): number {
        return this.getVisibleDayOffset() + localDay;
    }

    private getTotalPeriodLength(): number {
        const diff = Math.floor((this.periodEnd.getTime() - this.periodStart.getTime()) / 86400000) + 1;
        return Math.max(diff, 1);
    }

    private toCellKey(personnelId: string, day: number): string {
        return `${personnelId}::${day}`;
    }

    private createVersion(action: string): void {
        if (!this.planningData || !this.currentService) {
            return;
        }

        const author = localStorage.getItem('nom') || 'Gestionnaire';
        this.planningService.saveVersion({
            serviceId: this.currentService.id,
            serviceName: this.currentService.name,
            weekStart: this.periodStart,
            weekEnd: this.periodEnd,
            author,
            comment: action,
            assignmentsCount: this.allDaysPlanning.length
        })
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: entry => {
                    this.versionHistory = [entry, ...this.versionHistory.filter(item => item.id !== entry.id)];
                    this.currentVersion = entry.versionLabel;
                    this.lastSavedAt = entry.createdAt;
                    this.planningData!.history.unshift({
                        id: entry.id,
                        at: entry.createdAt,
                        author: entry.author,
                        action,
                        details: `${entry.versionLabel} (${entry.assignmentsCount} affectations)`
                    });

                    if (action.includes('Soumission')) {
                        this.planningNotificationService.showInfo('Planning soumis pour validation (workflow Module 3).');
                    } else {
                        this.planningNotificationService.showSuccess('Brouillon sauvegardé.');
                    }
                },
                error: () => {
                    this.planningNotificationService.showError('Impossible de sauvegarder la version côté API.');
                }
            });
    }

    private loadVersionHistory(showToast = false): void {
        if (!this.currentService) {
            this.versionHistory = [];
            return;
        }

        this.planningService.getVersions(this.currentService.id, this.periodStart, this.periodEnd)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: versions => {
                    this.versionHistory = versions;
                    if (versions.length > 0) {
                        this.currentVersion = versions[0].versionLabel;
                        this.lastSavedAt = versions[0].createdAt;
                    }

                    if (showToast) {
                        if (versions.length === 0) {
                            this.planningNotificationService.showInfo('Aucune version disponible.');
                            return;
                        }

                        const summary = versions
                            .slice(0, 5)
                            .map(item => `${item.versionLabel} • ${new Date(item.createdAt).toLocaleString('fr-FR')} • ${item.author}`)
                            .join('\n');
                        this.planningNotificationService.showInfo(`Historique:\n${summary}`);
                    }
                },
                error: () => {
                    if (showToast) {
                        this.planningNotificationService.showError('Impossible de charger l\'historique des versions.');
                    }
                }
            });
    }

    private loadPlanningOverview(): void {
        if (!this.currentService) {
            this.planningOverviewRows = [];
            return;
        }

        this.loadingOverview = true;
        this.planningService
            .getPlanningOverview(this.currentService.id, this.periodStart)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: rows => {
                    this.planningOverviewRows = rows || [];
                    this.loadingOverview = false;
                },
                error: () => {
                    this.planningOverviewRows = [];
                    this.loadingOverview = false;
                }
            });
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
