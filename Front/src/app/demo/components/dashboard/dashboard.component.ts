import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, firstValueFrom, takeUntil } from 'rxjs';
import { CurrentServiceService, ServiceDashboardSnapshot } from '../../service/current-service.service';
import { DashboardService, DashboardData, PlanningDataResponse } from '../../service/dashboard.service';
import { ServiceSelectionService } from '../../service/service-selection.service';
import { AuthService } from '../../service/auth.service';
import { PerimeterService, PerimeterFilter } from '../../service/perimeter.service';

interface PlanningCell {
    status?: 'jour' | 'nuit' | 'garde' | 'astreinte' | 'conflit' | 'conges' | 'formation' | 'repos';
    note?: string;
    personnel?: string;
    conflictWith?: string[];
}

interface PlanningRow {
    id: string;
    name: string;
    role: string;
    avatar?: string;
    specialty: string;
    cells: PlanningCell[];
    stats?: {
        totalHours: number;
        nightShifts: number;
        weekendShifts: number;
    };
}

interface StatItem {
    label: string;
    value: number;
    target: number;
    subLabel: string;
    color: string;
    icon: string;
    trend: 'up' | 'down' | 'stable';
    trendValue?: number;
}

interface Notification {
    id: string;
    title: string;
    subtitle: string;
    time: string;
    type: 'info' | 'warning' | 'success' | 'urgent';
    read: boolean;
    actionable: boolean;
    actionLabel?: string;
    actionRoute?: string;
}

interface WorkflowStep {
    id: string;
    title: string;
    subtitle: string;
    status: 'done' | 'pending' | 'blocked' | 'in-progress';
    statusLabel: string;
    assignedTo?: string;
    dueDate?: Date;
    comments?: number;
}

interface AISuggestion {
    id: string;
    text: string;
    impact: 'high' | 'medium' | 'low';
    category: 'optimisation' | 'conflit' | 'remplacement' | 'equilibre';
    actionable: boolean;
}

interface PersonnelAvailability {
    id: string;
    name: string;
    status: 'disponible' | 'indisponible' | 'conges' | 'formation';
    nextAvailable?: string;
    reason?: string;
}

interface WeekCandidate {
    weekStart: Date;
    weekEnd: Date;
}

@Component({
    selector: 'app-dashboard',
    templateUrl: './dashboard.component.html',
    styleUrls: ['./dashboard.css']
})
export class DashboardComponent implements OnInit, OnDestroy {
    isLoading = false;
    selectedDate = new Date();
    serviceLabel = 'Chargement...';
    weekLabel = 'Semaine 25 - 31 Mars 2024';
    autoSelectedWeek = false;
    autoSelectedWeekReason = '';
    planningPeriodTypeLabel = '';
    planningWorkflowLabel = '';
    
    // Gestion de l'absence de planning
    hasPlanning = true;
    noPlanningMessage = '';
    planningPendingValidation = false;
    planningWorkflowStatus = '';
    
    // Données pour le planning
    planningDays = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
    planningDaysShort = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
    
    planningRows: PlanningRow[] = [
        {
            id: '1',
            name: 'Dr. Sophie Dupont',
            role: 'Médecin senior',
            specialty: 'Cardiologie interventionnelle',
            cells: [
                { status: 'jour', note: 'Consultations', personnel: 'Dr. Dupont' },
                { status: 'jour', note: 'Consultations', personnel: 'Dr. Dupont' },
                { status: 'nuit', note: 'Garde', personnel: 'Dr. Dupont' },
                { status: 'conflit', note: 'Conflit horaire', personnel: 'Dr. Dupont', conflictWith: ['Dr. Martin'] },
                { status: 'jour', note: 'Procédures', personnel: 'Dr. Dupont' },
                { status: 'garde', note: 'Astreinte', personnel: 'Dr. Dupont' },
                { status: 'repos' }
            ],
            stats: {
                totalHours: 42,
                nightShifts: 2,
                weekendShifts: 1
            }
        },
        {
            id: '2',
            name: 'Dr. Thomas Martin',
            role: 'Médecin',
            specialty: 'Rythmologie',
            cells: [
                { status: 'nuit', note: 'Garde nuit', personnel: 'Dr. Martin' },
                { status: 'nuit', note: 'Garde nuit', personnel: 'Dr. Martin' },
                { status: 'repos' },
                { status: 'jour', note: 'Consultations', personnel: 'Dr. Martin' },
                { status: 'jour', note: 'Consultations', personnel: 'Dr. Martin' },
                { status: 'jour', note: 'Consultations', personnel: 'Dr. Martin' },
                { status: 'repos' }
            ],
            stats: {
                totalHours: 38,
                nightShifts: 2,
                weekendShifts: 0
            }
        },
        {
            id: '3',
            name: 'Marie Rossi',
            role: 'Infirmière coordinatrice',
            specialty: 'Soins intensifs',
            cells: [
                { status: 'jour', note: 'Soins', personnel: 'M. Rossi' },
                { status: 'jour', note: 'Soins', personnel: 'M. Rossi' },
                { status: 'jour', note: 'Soins', personnel: 'M. Rossi' },
                { status: 'astreinte', note: 'Astreinte', personnel: 'M. Rossi' },
                { status: 'astreinte', note: 'Astreinte', personnel: 'M. Rossi' },
                { status: 'repos' },
                { status: 'repos' }
            ],
            stats: {
                totalHours: 35,
                nightShifts: 0,
                weekendShifts: 0
            }
        },
        {
            id: '4',
            name: 'Dr. Claire Bernard',
            role: 'Chef de clinique',
            specialty: 'Imagerie cardiaque',
            cells: [
                { status: 'jour', note: 'Echographies', personnel: 'Dr. Bernard' },
                { status: 'jour', note: 'Echographies', personnel: 'Dr. Bernard' },
                { status: 'jour', note: 'Echographies', personnel: 'Dr. Bernard' },
                { status: 'jour', note: 'Staff', personnel: 'Dr. Bernard' },
                { status: 'formation', note: 'Formation', personnel: 'Dr. Bernard' },
                { status: 'formation', note: 'Formation', personnel: 'Dr. Bernard' },
                { status: 'repos' }
            ],
            stats: {
                totalHours: 32,
                nightShifts: 0,
                weekendShifts: 0
            }
        },
        {
            id: '5',
            name: 'Jean Moreau',
            role: 'Infirmier',
            specialty: 'Cardiologie',
            cells: [
                { status: 'nuit', note: 'Garde nuit', personnel: 'J. Moreau' },
                { status: 'nuit', note: 'Garde nuit', personnel: 'J. Moreau' },
                { status: 'repos' },
                { status: 'jour', note: 'Soins', personnel: 'J. Moreau' },
                { status: 'jour', note: 'Soins', personnel: 'J. Moreau' },
                { status: 'jour', note: 'Soins', personnel: 'J. Moreau' },
                { status: 'repos' }
            ],
            stats: {
                totalHours: 36,
                nightShifts: 2,
                weekendShifts: 0
            }
        }
    ];

    // Statistiques améliorées
    stats: StatItem[] = [
        { 
            label: 'Postes pourvus', 
            value: 85, 
            target: 90,
            subLabel: '15 postes ouverts', 
            color: '#3b82f6',
            icon: 'pi pi-users',
            trend: 'up',
            trendValue: 5
        },
        { 
            label: 'Charge équipe', 
            value: 78, 
            target: 85,
            subLabel: 'Moyenne 42h/semaine', 
            color: '#22c55e',
            icon: 'pi pi-chart-line',
            trend: 'down',
            trendValue: 3
        },
        { 
            label: 'Taux de conformité', 
            value: 92, 
            target: 95,
            subLabel: 'Règles respectées', 
            color: '#a855f7',
            icon: 'pi pi-check-circle',
            trend: 'stable'
        },
        { 
            label: 'Satisfaction', 
            value: 88, 
            target: 90,
            subLabel: 'Score équipe', 
            color: '#f97316',
            icon: 'pi pi-star',
            trend: 'up',
            trendValue: 2
        }
    ];

    // Notifications avec types
    notifications: Notification[] = [
        {
            id: '1',
            title: 'Planning Cardiologie en attente de validation',
            subtitle: 'Dr. Moreau doit valider avant 18h',
            time: 'Il y a 2h',
            type: 'warning',
            read: false,
            actionable: true,
            actionLabel: 'Valider maintenant',
            actionRoute: '/planning/validation'
        },
        {
            id: '2',
            title: 'Conflit détecté dans le planning',
            subtitle: 'Dr. Dupont et Dr. Martin - Garde du 25/03',
            time: 'Il y a 30min',
            type: 'urgent',
            read: false,
            actionable: true,
            actionLabel: 'Résoudre',
            actionRoute: '/planning/conflits'
        },
        {
            id: '3',
            title: 'Nouveau remplaçant disponible',
            subtitle: 'Dr. Chen peut assurer les gardes cette semaine',
            time: 'Il y a 1h',
            type: 'success',
            read: false,
            actionable: true,
            actionLabel: 'Voir profil',
            actionRoute: '/personnel/remplacants'
        },
        {
            id: '4',
            title: 'Mise à jour réglementaire',
            subtitle: 'Nouvelles règles de temps de repos',
            time: 'Il y a 3h',
            type: 'info',
            read: true,
            actionable: false
        }
    ];

    // Suggestions IA améliorées
    suggestions: AISuggestion[] = [
        {
            id: '1',
            text: 'Dr. Dupont : 2 gardes consécutives détectées (risque de fatigue)',
            impact: 'high',
            category: 'conflit',
            actionable: true
        },
        {
            id: '2',
            text: 'Équilibrer les rotations de nuit : 3 personnels surchargés',
            impact: 'medium',
            category: 'equilibre',
            actionable: true
        },
        {
            id: '3',
            text: 'Optimisation possible : décaler l\'astreinte de M. Rossi au vendredi',
            impact: 'medium',
            category: 'optimisation',
            actionable: true
        },
        {
            id: '4',
            text: 'Remplacement suggéré : Inf. Petit disponible pour les gardes',
            impact: 'high',
            category: 'remplacement',
            actionable: true
        }
    ];

    // Workflow steps amélioré
    workflowSteps: WorkflowStep[] = [
        {
            id: '1',
            title: 'Brouillon',
            subtitle: 'Préparation du planning',
            status: 'done',
            statusLabel: 'Validé',
            assignedTo: 'Dr. Martin',
            dueDate: new Date('2024-03-20'),
            comments: 3
        },
        {
            id: '2',
            title: 'Service Cardiologie',
            subtitle: 'Validation chef de service',
            status: 'in-progress',
            statusLabel: 'En cours',
            assignedTo: 'Dr. Moreau',
            dueDate: new Date('2024-03-22'),
            comments: 5
        },
        {
            id: '3',
            title: 'Direction des soins',
            subtitle: 'Validation ressources',
            status: 'pending',
            statusLabel: 'En attente',
            assignedTo: 'Mme. Lambert',
            dueDate: new Date('2024-03-23')
        },
        {
            id: '4',
            title: 'RH',
            subtitle: 'Validation finale',
            status: 'blocked',
            statusLabel: 'Bloqué',
            assignedTo: 'Service RH',
            dueDate: new Date('2024-03-25'),
            comments: 1
        }
    ];

    // Disponibilités du personnel
    availabilities: PersonnelAvailability[] = [
        {
            id: '1',
            name: 'Dr. Sophie Dupont',
            status: 'disponible',
            nextAvailable: 'Maintenant'
        },
        {
            id: '2',
            name: 'Dr. Thomas Martin',
            status: 'indisponible',
            nextAvailable: '27/03',
            reason: 'Garde précédente'
        },
        {
            id: '3',
            name: 'Marie Rossi',
            status: 'conges',
            nextAvailable: '01/04',
            reason: 'Congés annuels'
        },
        {
            id: '4',
            name: 'Jean Moreau',
            status: 'disponible',
            nextAvailable: 'Maintenant'
        }
    ];

    // ─── Filtrage dashboard par spécialité (dynamique selon le service) ───────────────
    dashboardFilter = 'all';

    setDashboardFilter(key: string): void {
        this.dashboardFilter = key;
    }

    /**
     * Retourne la spécialité effective d'une ligne.
     * Le backend envoie la spécialité tantôt dans `specialty`/`specialite`,
     * tantôt dans `poste` → mappé sur `role`. On utilise `specialty` en priorité,
     * sinon on tombe sur `role` (qui contient alors le poste/spécialité réel).
     */
    private rowSpecialty(row: PlanningRow): string {
        const sp = (row.specialty || '').trim();
        if (sp && sp.toLowerCase() !== 'personnel') { return sp; }
        return (row.role || '').trim();
    }

    /**
     * Boutons-pills dynamiques : extraits des spécialités réelles du service actif.
     * Format : [{ key, label, count }]
     */
    /** Vrai uniquement si le planning a été approuvé en dernier par le super admin (statut VALIDE). */
    get planningApprovedBySuperAdmin(): boolean {
        return this.normalizeWorkflowStatus(this.planningWorkflowStatus) === 'VALIDE';
    }

    get isWorkflowPendingValidation(): boolean {
        return this.isPendingValidationStatus(this.planningWorkflowStatus);
    }

    get pendingValidationMessage(): string {
        const status = this.normalizeWorkflowStatus(this.planningWorkflowStatus);
        if (status === 'EN_ATTENTE_VALIDATION_FINALE') {
            return "Ce planning est en validation finale, en attente de l'approbation du Super Administrateur.";
        }
        if (status.startsWith('EN_ATTENTE_') || status === 'EN_ATTENTE_VALIDATION') {
            return 'Ce planning est soumis et attend la validation des étapes configurées.';
        }
        return 'Ce planning est en cours de validation.';
    }

    get approvalWaitingMessage(): string {
        const status = this.normalizeWorkflowStatus(this.planningWorkflowStatus);
        if (status === 'REJETE') {
            return 'Ce planning a été rejeté. Veuillez corriger et resoumettre pour approbation.';
        }
        if (status === 'BROUILLON' || status === '') {
            return "Ce planning est en cours de préparation et n'a pas encore été soumis pour validation.";
        }
        if (status === 'EN_ATTENTE_VALIDATION_FINALE') {
            return "Ce planning est en cours de validation, en attente de l'approbation finale du Super Administrateur.";
        }
        return 'Ce planning est soumis et attend la validation des étapes configurées.';
    }

    get availableFilters(): { key: string; label: string; count: number }[] {
        const counts = new Map<string, number>();
        for (const row of this.planningRows) {
            const key = this.rowSpecialty(row).toLowerCase();
            if (key && key !== 'personnel') {
                counts.set(key, (counts.get(key) || 0) + 1);
            }
        }
        const items = Array.from(counts.entries())
            .map(([key, count]) => ({
                key,
                label: key.charAt(0).toUpperCase() + key.slice(1),
                count
            }))
            .sort((a, b) => a.label.localeCompare(b.label, 'fr'));

        return [{ key: 'all', label: 'Tous', count: this.planningRows.length }, ...items];
    }

    get filteredPlanningRows(): PlanningRow[] {
        if (this.dashboardFilter === 'all') {
            return this.planningRows;
        }
        return this.planningRows.filter(row =>
            this.rowSpecialty(row).toLowerCase() === this.dashboardFilter
        );
    }
    // ────────────────────────────────────────────────────────────────────────────

    // Statistiques supplémentaires
    occupancyRate = 85;
    conflictCount = 3;
    pendingValidations = 2;
    openPositions = 4;

    private readonly destroy$ = new Subject<void>();

    constructor(
        private readonly router: Router,
        private readonly currentServiceService: CurrentServiceService,
        private readonly dashboardService: DashboardService,
        private readonly serviceSelectionService: ServiceSelectionService,
        private readonly authService: AuthService,
        private readonly perimeterService: PerimeterService
    ) {}

    ngOnInit(): void {
        // Écouter les changements de service depuis le topbar
        this.serviceSelectionService.currentService$
            .pipe(takeUntil(this.destroy$))
            .subscribe(service => {
                if (service) {
                    console.log('🟢 Dashboard: Service sélectionné:', service.nom);
                    this.serviceLabel = service.nom;
                    this.loadDashboardData(service.id.toString());
                }
            });

        this.currentServiceService.isLoading$
            .pipe(takeUntil(this.destroy$))
            .subscribe(status => {
                this.isLoading = status;
            });
    }

    loadDashboardData(serviceId: string): void {
        console.log('🟢 DashboardComponent.loadDashboardData() appelé avec serviceId:', serviceId);
        this.isLoading = true;
        this.hasPlanning = false; // Défaut : pas de planning jusqu'à preuve du contraire
        this.planningPendingValidation = false;
        this.planningWorkflowStatus = '';
        this.dashboardFilter = 'all'; // réinitialiser le filtre au changement de service
        
        // Obtenir le contexte utilisateur et calculer le filtre de périmètre
        const userContext = this.authService.getCurrentUser();
        const filter = this.perimeterService.getPerimeterFilter(userContext);
        console.log('🔐 Filtre de périmètre appliqué:', filter);
        
        // Charger les données réelles depuis le backend avec filtrage par périmètre
        const actualServiceId = serviceId === 'all' ? undefined : serviceId;
        console.log('🟢 Appel DashboardService avec actualServiceId:', actualServiceId);
        
        this.dashboardService.getDashboardDataWithPerimeter(filter, actualServiceId)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (data) => {
                    console.log('✅ Données réelles reçues (avec périmètre), appel applyRealData()');
                    this.applyRealData(data);
                    // Charger le planning sur un service explicite uniquement.
                    // Évite le fallback forcé vers serviceId=1 (Cardiologie).
                    const planningServiceId = this.resolvePlanningServiceId(actualServiceId, filter);
                    if (!planningServiceId) {
                        this.hasPlanning = false;
                        this.noPlanningMessage = 'Sélectionnez un service pour afficher le planning et son workflow.';
                        this.isLoading = false;
                        return;
                    }
                    this.loadPlanningDetails(planningServiceId, this.serviceLabel);
                },
                error: (error) => {
                    console.error('❌ Erreur chargement dashboard, fallback vers mock:', error);
                    this.hasPlanning = false;
                    this.noPlanningMessage = `Impossible de charger les données du service "${this.serviceLabel}".`;
                    this.isLoading = false;
                    // Fallback sur les données mockées
                    this.currentServiceService.loadDashboardSnapshot(serviceId)
                        .pipe(takeUntil(this.destroy$))
                        .subscribe(snapshot => {
                            console.log('📦 Utilisation des données mock (fallback)');
                            this.applySnapshot(snapshot);
                        });
                }
            });
    }

    private async loadPlanningDetails(serviceId: string, serviceName: string): Promise<void> {
        console.log('🔵 Chargement du planning de la semaine courante pour serviceId:', serviceId);

        // Toujours utiliser la semaine courante (lundi au dimanche de cette semaine)
        const today = new Date();
        const dayOfWeek = today.getDay();
        const mondayDiff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        const weekStart = new Date(today);
        weekStart.setDate(today.getDate() + mondayDiff);
        weekStart.setHours(0, 0, 0, 0);
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);
        weekEnd.setHours(23, 59, 59, 999);

        // Mettre à jour selectedDate pour que getDayDate() affiche les bonnes dates de colonnes
        this.selectedDate = new Date(weekStart);

        // Mettre à jour weekLabel avec la semaine courante
        const fmt = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
        this.weekLabel = `Semaine ${fmt(weekStart)} - ${fmt(weekEnd)}`;
        this.autoSelectedWeek = false;
        this.autoSelectedWeekReason = '';
        console.log('📅 Semaine courante dashboard:', fmt(weekStart), '-', fmt(weekEnd));

        // Obtenir le filtre de périmètre
        const userContext = this.authService.getCurrentUser();
        const filter = this.perimeterService.getPerimeterFilter(userContext);

        try {
            const candidates = await this.buildWeekCandidates(filter, serviceId, weekStart, weekEnd);
            let fallbackCandidate: { data: PlanningDataResponse; week: WeekCandidate } | null = null;

            for (const week of candidates) {
                const planningData = await firstValueFrom(
                    this.dashboardService.getPlanningDataWithPerimeter(filter, serviceId, serviceName, week.weekStart, week.weekEnd)
                );

                const hasPersonnel = !!planningData?.personnel?.length;
                if (!hasPersonnel || !planningData) {
                    continue;
                }

                const wfStatus = this.normalizeWorkflowStatus(planningData.workflowStatus);

                // Priorité absolue : afficher une semaine validée (inclut planning urgence validé super-admin).
                if (wfStatus === 'VALIDE') {
                    this.applyPlanningState(planningData, week.weekStart, week.weekEnd);
                    if (this.toIsoDateOnly(week.weekStart) !== this.toIsoDateOnly(weekStart)) {
                        this.autoSelectedWeek = true;
                        this.autoSelectedWeekReason = 'Semaine validée automatiquement affichée (validation Super Admin)';
                    }
                    this.isLoading = false;
                    return;
                }

                // Fallback si aucune semaine validée trouvée.
                if (!fallbackCandidate) {
                    fallbackCandidate = { data: planningData, week };
                }
            }

            if (fallbackCandidate) {
                this.applyPlanningState(fallbackCandidate.data, fallbackCandidate.week.weekStart, fallbackCandidate.week.weekEnd);
                if (this.toIsoDateOnly(fallbackCandidate.week.weekStart) !== this.toIsoDateOnly(weekStart)) {
                    this.autoSelectedWeek = true;
                    this.autoSelectedWeekReason = 'Semaine la plus récente disponible automatiquement affichée';
                }
                this.isLoading = false;
                return;
            }

            this.hasPlanning = false;
            this.noPlanningMessage = `Aucun planning disponible pour "${this.serviceLabel}" cette semaine (${fmt(weekStart)} – ${fmt(weekEnd)}).`;
            this.isLoading = false;
        } catch (error) {
            console.error('❌ Erreur chargement planning multi-semaines:', error);
            this.hasPlanning = false;
            this.noPlanningMessage = `Impossible de charger le planning pour "${this.serviceLabel}".`;
            this.isLoading = false;
        }
    }

    private async buildWeekCandidates(
        filter: PerimeterFilter,
        serviceId: string,
        currentWeekStart: Date,
        currentWeekEnd: Date
    ): Promise<WeekCandidate[]> {
        const rows = await firstValueFrom(
            this.dashboardService.getPlanningOverviewRowsWithPerimeter(filter, serviceId)
        );

        const byWeekKey = new Map<string, WeekCandidate>();
        const currentKey = this.toIsoDateOnly(currentWeekStart);
        byWeekKey.set(currentKey, {
            weekStart: new Date(currentWeekStart),
            weekEnd: new Date(currentWeekEnd)
        });

        for (const row of rows) {
            const rowStartRaw = row?.weekStart;
            if (!rowStartRaw) {
                continue;
            }

            const rowStart = new Date(rowStartRaw);
            if (Number.isNaN(rowStart.getTime())) {
                continue;
            }

            rowStart.setHours(0, 0, 0, 0);
            const rowEnd = row?.weekEnd ? new Date(row.weekEnd) : new Date(rowStart);
            if (Number.isNaN(rowEnd.getTime())) {
                rowEnd.setTime(rowStart.getTime());
            }
            rowEnd.setHours(23, 59, 59, 999);

            const key = this.toIsoDateOnly(rowStart);
            if (!byWeekKey.has(key)) {
                byWeekKey.set(key, { weekStart: rowStart, weekEnd: rowEnd });
            }
        }

        return Array.from(byWeekKey.values())
            .sort((a, b) => b.weekStart.getTime() - a.weekStart.getTime());
    }

    private resolvePlanningServiceId(actualServiceId: string | undefined, filter: PerimeterFilter): string | null {
        if (actualServiceId && actualServiceId !== 'all') {
            return actualServiceId;
        }
        if (filter.serviceId) {
            return String(filter.serviceId);
        }
        return null;
    }

    private applyPlanningState(planningData: PlanningDataResponse, weekStart: Date, weekEnd: Date): void {
        const fmt = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

        this.selectedDate = new Date(weekStart);
        this.weekLabel = `Semaine ${fmt(weekStart)} - ${fmt(weekEnd)}`;

        this.hasPlanning = true;
        this.transformPlanningData(planningData);

        const wfStatus = this.normalizeWorkflowStatus(planningData.workflowStatus);
        this.planningWorkflowStatus = wfStatus;
        this.planningPendingValidation = this.isPendingValidationStatus(wfStatus);
        this.planningWorkflowLabel = this.getWorkflowDisplayLabel(wfStatus);
        this.planningPeriodTypeLabel = this.getPeriodTypeLabel(weekStart, weekEnd);

        const wfId = planningData.weekWorkflowId || planningData.workflowId;
        if (wfId) {
            this.loadWorkflowSteps(wfId);
        } else {
            this.workflowSteps = [];
        }
    }

    private toIsoDateOnly(date: Date): string {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    private getWorkflowDisplayLabel(status: string): string {
        const normalized = this.normalizeWorkflowStatus(status);
        if (normalized === 'VALIDE') {
            return 'Workflow: validé (toutes les étapes)';
        }
        if (normalized === 'REJETE') {
            return 'Workflow: rejeté';
        }
        if (this.isPendingValidationStatus(normalized)) {
            return 'Workflow: en attente de validation';
        }
        return 'Workflow: brouillon';
    }

    private getPeriodTypeLabel(weekStart: Date, weekEnd: Date): string {
        const days = Math.max(1, Math.round((weekEnd.getTime() - weekStart.getTime()) / 86400000) + 1);
        if (days <= 7) {
            return 'Période: hebdomadaire';
        }
        if (days >= 28 && days <= 31) {
            return 'Période: mensuelle';
        }
        return `Période: ${days} jours`;
    }

    private loadWorkflowSteps(planningId: number): void {
        this.dashboardService.getWorkflowPlanningDetails(planningId)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (data) => {
                    if (!data || !data.etapes || data.etapes.length === 0) {
                        this.workflowSteps = [];
                        return;
                    }
                    const etapes: any[] = data.etapes;
                    const planning = data.planning;
                    const historique: any[] = data.historique || [];
                    const etapeActuelle: number = planning?.etapeActuelle ?? 1;
                    const dbStatut: string = planning?.statut ?? '';
                    const prochainNom: string = planning?.prochainValidateurNom || '';

                    this.workflowSteps = etapes.map(etape => {
                        const stepNum: number = etape.order;
                        let status: WorkflowStep['status'];
                        let statusLabel: string;

                        if (dbStatut === 'VALIDE') {
                            status = 'done'; statusLabel = 'Validé';
                        } else if (dbStatut === 'REJETE') {
                            if (stepNum < etapeActuelle)      { status = 'done';        statusLabel = 'Validé'; }
                            else if (stepNum === etapeActuelle) { status = 'blocked';    statusLabel = 'Rejeté'; }
                            else                               { status = 'pending';     statusLabel = 'En attente'; }
                        } else if (!dbStatut || dbStatut === 'BROUILLON') {
                            status = 'pending'; statusLabel = 'En attente';
                        } else {
                            // EN_ATTENTE_VALIDATION, EN_ATTENTE_VALIDATION_FINALE…
                            if (stepNum < etapeActuelle)      { status = 'done';        statusLabel = 'Validé'; }
                            else if (stepNum === etapeActuelle) { status = 'in-progress'; statusLabel = 'En cours'; }
                            else                               { status = 'pending';     statusLabel = 'En attente'; }
                        }

                        const histEntry = historique.find(h => parseInt(h.stepId, 10) === stepNum);
                        let assignedTo: string | undefined;
                        if (status === 'done' && histEntry) {
                            assignedTo = histEntry.actorRole;
                        } else if (status === 'in-progress' && prochainNom) {
                            assignedTo = prochainNom;
                        } else {
                            assignedTo = etape.validatorRole;
                        }

                        return {
                            id: String(etape.id),
                            title: etape.label || `Étape ${stepNum}`,
                            subtitle: status === 'done' ? 'Approuvé'
                                    : status === 'blocked' ? 'Rejeté'
                                    : status === 'in-progress' ? 'En attente de validation'
                                    : 'En attente',
                            status,
                            statusLabel,
                            assignedTo
                        } as WorkflowStep;
                    });
                }
            });
    }

    private transformPlanningData(planningData: any): void {
        console.log('🔄 Transformation du planning en vue grille...');
        
        // Créer une map pour le personnel — normaliser les IDs en String pour éviter les
        // problèmes de correspondance numérique/chaîne (MySQL retourne des entiers).
        const personnelMap = new Map<string, any>();
        planningData.personnel.forEach((p: any) => {
            personnelMap.set(String(p.id), p);
        });
        
        // Grouper les affectations par personnel (clés normalisées en String)
        const assignmentsByPersonnel = new Map<string, Map<number, any>>();
        
        planningData.assignments.forEach((assignment: any) => {
            const pid = String(assignment.personnelId);
            if (!assignmentsByPersonnel.has(pid)) {
                assignmentsByPersonnel.set(pid, new Map());
            }
            assignmentsByPersonnel.get(pid)!.set(Number(assignment.day), assignment);
        });
        
        // Construire les lignes du planning
        const rows: PlanningRow[] = [];
        
        // D'abord : personnel ayant des affectations
        assignmentsByPersonnel.forEach((assignmentsMap, personnelId) => {
            const personnel = personnelMap.get(personnelId);
            if (!personnel) return;
            
            // Créer les 7 cellules pour chaque jour de la semaine
            const cells: PlanningCell[] = [];
            for (let day = 0; day < 7; day++) {
                const assignment = assignmentsMap.get(day);
                if (assignment) {
                    cells.push({
                        status: this.mapShiftType(assignment.shiftType),
                        note: assignment.posteLabel || assignment.note || this.getDefaultNote(assignment.shiftType),
                        personnel: `${personnel.prenom} ${personnel.nom}`
                    });
                } else {
                    // Pas d'affectation ce jour = case vide
                    cells.push({});
                }
            }
            
            rows.push({
                id: personnelId,
                name: `${personnel.prenom} ${personnel.nom}`,
                role: personnel.poste || personnel.role || 'Personnel',
                // Essayer tous les noms de champ possibles envoyés par le backend
                specialty: personnel.specialite || personnel.specialty || personnel.Specialite || '',
                cells: cells,
                stats: this.calculatePersonnelStats(cells)
            });
        });

        // Ensuite : personnel sans aucune affectation (lignes vides mais visibles)
        planningData.personnel.forEach((p: any) => {
            if (!assignmentsByPersonnel.has(String(p.id))) {
                const emptyCells: PlanningCell[] = Array.from({ length: 7 }, () => ({}));
                rows.push({
                    id: String(p.id),
                    name: `${p.prenom} ${p.nom}`,
                    role: p.poste || p.role || 'Personnel',
                    specialty: p.specialite || p.specialty || p.Specialite || '',
                    cells: emptyCells,
                    stats: { totalHours: 0, nightShifts: 0, weekendShifts: 0 }
                });
            }
        });
        
        console.log('✅ Planning transformé:', rows.length, 'lignes (dont', planningData.personnel.length - assignmentsByPersonnel.size, 'sans affectations)');
        if (rows.length === 0 && planningData.personnel?.length > 0) {
            // Sécurité : si aucun row mais du personnel existe, les afficher quand même
            planningData.personnel.forEach((p: any) => {
                const emptyCells: PlanningCell[] = Array.from({ length: 7 }, () => ({}));
                rows.push({
                    id: String(p.id),
                    name: `${p.prenom} ${p.nom}`,
                    role: p.poste || p.role || 'Personnel',
                    specialty: p.specialite || p.specialty || p.Specialite || '',
                    cells: emptyCells,
                    stats: { totalHours: 0, nightShifts: 0, weekendShifts: 0 }
                });
            });
        }
        this.dashboardFilter = 'all'; // reset pills quand les données du service changent
        this.planningRows = rows;
    }
    
    private mapShiftType(shiftType: string): 'jour' | 'nuit' | 'garde' | 'astreinte' | 'conflit' | 'conges' | 'formation' | 'repos' {
        const typeMap: Record<string, any> = {
            'jour': 'jour',
            'nuit': 'nuit',
            'garde': 'garde',
            'astreinte': 'astreinte',
            'repos': 'repos',
            'conges': 'conges',
            'congés': 'conges',
            'formation': 'formation'
        };
        return typeMap[shiftType.toLowerCase()] || 'jour';
    }
    
    private getDefaultNote(shiftType: string): string {
        const noteMap: Record<string, string> = {
            'jour': 'Service',
            'nuit': 'Garde nuit',
            'garde': 'Garde',
            'astreinte': 'Astreinte',
            'formation': 'Formation',
            'conges': 'Congés',
            'congés': 'Congés',
            'repos': 'Repos'
        };
        return noteMap[shiftType.toLowerCase()] || 'Service';
    }
    
    private calculatePersonnelStats(cells: PlanningCell[]): { totalHours: number; nightShifts: number; weekendShifts: number } {
        let nightShifts = 0;
        let weekendShifts = 0;
        let totalHours = 0;
        
        cells.forEach((cell, index) => {
            if (cell.status === 'nuit') nightShifts++;
            if ((index === 5 || index === 6) && cell.status !== 'repos') weekendShifts++;
            
            // Estimation des heures (jour=8h, nuit=12h, garde=24h, astreinte=0h)
            if (cell.status === 'jour') totalHours += 8;
            else if (cell.status === 'nuit') totalHours += 12;
            else if (cell.status === 'garde') totalHours += 24;
        });
        
        return { totalHours, nightShifts, weekendShifts };
    }

    private normalizeWorkflowStatus(status?: string | null): string {
        return (status || '').trim().toUpperCase();
    }

    private isPendingValidationStatus(status?: string | null): boolean {
        const normalizedStatus = this.normalizeWorkflowStatus(status);
        return normalizedStatus === 'EN_COURS_VALIDATION'
            || normalizedStatus === 'EN_ATTENTE_VALIDATION'
            || normalizedStatus === 'EN_ATTENTE_VALIDATION_N1'
            || normalizedStatus === 'EN_ATTENTE_VALIDATION_N2'
            || normalizedStatus === 'EN_ATTENTE_VALIDATION_RH'
            || normalizedStatus === 'EN_ATTENTE_VALIDATION_FINALE'
            || normalizedStatus === 'EN_ATTENTE_N1'
            || normalizedStatus === 'EN_ATTENTE_N2';
    }

    private applyRealData(data: DashboardData): void {
        console.log('🟢 applyRealData() appelé avec data:', data);
        // Mise à jour des statistiques principales
        this.occupancyRate = data.stats.chargeEquipe;
        this.conflictCount = data.quickStats.conflictCount;
        this.pendingValidations = data.quickStats.pendingValidations;
        this.openPositions = data.quickStats.openPositions;

        // Mise à jour des stats cards
        this.stats = [
            {
                label: 'Postes pourvus',
                value: data.stats.postesPourvus > 0 
                    ? Math.round((data.stats.postesPourvus / data.stats.totalPostes) * 100)
                    : 0,
                target: 90,
                subLabel: `${data.quickStats.openPositions} postes ouverts`,
                color: '#3b82f6',
                icon: 'pi pi-users',
                trend: 'up' as const,
                trendValue: 5
            },
            {
                label: 'Charge équipe',
                value: data.stats.chargeEquipe,
                target: 85,
                subLabel: 'Taux d\'occupation',
                color: '#22c55e',
                icon: 'pi pi-chart-line',
                trend: data.stats.chargeEquipe > 85 ? 'up' as const : 'down' as const,
                trendValue: 3
            },
            {
                label: 'Taux de conformité',
                value: data.stats.tauxConformite,
                target: 95,
                subLabel: 'Règles respectées',
                color: '#a855f7',
                icon: 'pi pi-check-circle',
                trend: 'stable' as const
            },
            {
                label: 'Satisfaction',
                value: data.stats.satisfactionScore,
                target: 90,
                subLabel: 'Score équipe',
                color: '#f97316',
                icon: 'pi pi-star',
                trend: 'up' as const,
                trendValue: 2
            }
        ];

        // Mise à jour des notifications avec les données réelles
        if (data.notifications.length > 0) {
            this.notifications = data.notifications;
        }

        // Mise à jour des disponibilités du personnel
        if (data.staffAvailabilities.length > 0) {
            this.availabilities = data.staffAvailabilities.map(staff => ({
                id: String(staff.id),
                name: `${staff.prenom} ${staff.nom}`,
                status: staff.status,
                nextAvailable: staff.nextAvailable || '—',
                reason: staff.reason
            }));
        }

        // Mise à jour du label de planning
        if (data.planningOverview) {
            const start = new Date(data.planningOverview.weekStart);
            const end = new Date(data.planningOverview.weekEnd);
            this.weekLabel = `Semaine ${start.toLocaleDateString('fr-FR')} - ${end.toLocaleDateString('fr-FR')}`;
        }

        this.currentServiceService.markLoadingDone();
    }

    private applySnapshot(snapshot: ServiceDashboardSnapshot): void {
        this.serviceLabel = snapshot.serviceLabel;
        this.weekLabel = snapshot.weekLabel;
        this.occupancyRate = snapshot.occupancyRate;
        this.conflictCount = snapshot.conflictCount;
        this.pendingValidations = snapshot.pendingValidations;
        this.openPositions = snapshot.openPositions;

        this.stats = this.stats.map((item, index) => {
            const factor = 0.92 + (snapshot.multiplier / (index + 2));
            return {
                ...item,
                value: Math.min(99, Math.round(item.value * factor)),
                target: Math.min(100, Math.round(item.target * (0.95 + snapshot.multiplier / 3)))
            };
        });

        this.suggestions = this.suggestions.map((item, index) => ({
            ...item,
            text: item.text.replace(/Cardiologie|service/gi, snapshot.serviceLabel).replace('du', `du ${snapshot.serviceLabel}`),
            impact: index % 3 === 0 ? 'high' : item.impact
        }));

        this.workflowSteps = this.workflowSteps.map((step, index) => ({
            ...step,
            subtitle: index === 1 ? `Validation ${snapshot.serviceLabel}` : step.subtitle
        }));

        this.dashboardFilter = 'all'; // reset pills
        this.planningRows = this.planningRows.map((row, index) => ({
            ...row,
            specialty: snapshot.serviceLabel,
            stats: row.stats ? {
                ...row.stats,
                totalHours: Math.max(28, Math.round(row.stats.totalHours * (0.9 + snapshot.multiplier / 4)))
            } : row.stats,
            cells: row.cells.map((cell, cellIndex) => {
                if (cellIndex === 0 && index % 2 === 0 && snapshot.serviceLabel !== 'Tous les services') {
                    return { ...cell, note: `${snapshot.serviceLabel} - ${cell.note || 'Affectation'}` };
                }
                return cell;
            })
        }));

        this.availabilities = this.availabilities.map((item, index) => ({
            ...item,
            status: index === 0 && snapshot.multiplier > 1.2 ? 'disponible' : item.status
        }));

        this.currentServiceService.markLoadingDone();
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    exportPlanning(): void {
        console.log('Export du planning');
    }

    sharePlanning(): void {
        console.log('Partage du planning');
    }

    /**
     * Vérifie si le bouton "Créer un planning" doit être affiché.
     * - Super admin   : toujours visible
     * - Admin GTA     : toujours visible
    * - Validateur RH / Planificateur RH : jamais visible (validation uniquement)
     * - Chef de service : visible si le service sélectionné est le leur
     * - Chef de pôle  : visible si le service sélectionné appartient à leur pôle
     */
    canShowCreatePlanningButton(): boolean {
        const userContext = this.authService.getCurrentUser();
        if (!userContext) {
            return false;
        }

        const role = userContext.roleNormalized;

        // Super admin, Admin GTA : toujours visible
        if (role === 'super-admin' || role === 'admin-gta') {
            return true;
        }

        // Rôles RH de validation : pas de création de planning
        if (role === 'validateur-rh' || role === 'planificateur-rh') {
            return false;
        }

        // Chef de service : visible uniquement pour son propre service
        if (role === 'chef-service') {
            const selectedService = this.serviceSelectionService.getCurrentService();
            return selectedService !== null &&
                   userContext.serviceId !== undefined &&
                   selectedService.id === userContext.serviceId;
        }

        // Chef de pôle : visible si le service sélectionné appartient à son pôle
        if (role === 'chef-pole') {
            const selectedService = this.serviceSelectionService.getCurrentService();
            return selectedService !== null &&
                   userContext.poleId !== undefined &&
                   selectedService.poleId !== undefined &&
                   selectedService.poleId === userContext.poleId;
        }

        return false;
    }

    createNewPlanning(): void {
        this.router.navigate(['/pages/planning']);
    }

    getDayDate(day: string): string {
        const dayIndex = this.planningDays.indexOf(day);
        if (dayIndex < 0) {
            return '';
        }

        // Utiliser selectedDate (= weekStart du planning chargé) comme base
        // et ajouter directement dayIndex pour aligner avec les dayIndex des affectations
        const baseDate = new Date(this.selectedDate);
        baseDate.setDate(baseDate.getDate() + dayIndex);

        const d = `${baseDate.getDate()}`.padStart(2, '0');
        const m = `${baseDate.getMonth() + 1}`.padStart(2, '0');
        return `${d}/${m}`;
    }

    handleNotificationAction(item: Notification): void {
        item.read = true;
        if (item.actionRoute) {
            this.router.navigate([item.actionRoute]);
        }
    }

    getStatusClass(status: string): string {
        const classes: { [key: string]: string } = {
            'jour': 'shift-jour',
            'nuit': 'shift-nuit',
            'garde': 'shift-garde',
            'astreinte': 'shift-astreinte',
            'conflit': 'shift-conflit',
            'conges': 'shift-conges',
            'formation': 'shift-formation',
            'repos': 'shift-repos'
        };
        return classes[status] || '';
    }

    getStatusLabel(status: string): string {
        const labels: { [key: string]: string } = {
            'jour': 'Jour',
            'nuit': 'Nuit',
            'garde': 'Garde',
            'astreinte': 'Astreinte',
            'conflit': 'Conflit',
            'conges': 'Congés',
            'formation': 'Formation',
            'repos': 'Repos'
        };
        return labels[status] || status;
    }

    getNotificationIcon(type: string): string {
        const icons: { [key: string]: string } = {
            'info': 'pi pi-info-circle',
            'warning': 'pi pi-exclamation-triangle',
            'success': 'pi pi-check-circle',
            'urgent': 'pi pi-exclamation-circle'
        };
        return icons[type] || 'pi pi-bell';
    }

    getSuggestionImpactClass(impact: string): string {
        return `impact-${impact}`;
    }

    getSuggestionIcon(category: string): string {
        const icons: { [key: string]: string } = {
            'optimisation': 'pi pi-chart-line',
            'conflit': 'pi pi-exclamation-triangle',
            'remplacement': 'pi pi-user-plus',
            'equilibre': 'pi pi-balance-scale'
        };
        return icons[category] || 'pi pi-lightbulb';
    }

    applySuggestion(suggestionId: string): void {
        console.log('Appliquer suggestion:', suggestionId);
        // Implémenter la logique d'application
    }

    viewAllNotifications(): void {
        this.router.navigate(['/notifications']);
    }

    viewWorkflowDetails(stepId: string): void {
        this.router.navigate(['/workflow', stepId]);
    }

    optimizeSchedule(): void {
        console.log('Lancement optimisation IA');
        // Implémenter la logique d'optimisation
    }

    getTrendIcon(trend: string): string {
        const icons: { [key: string]: string } = {
            'up': 'pi pi-arrow-up',
            'down': 'pi pi-arrow-down',
            'stable': 'pi pi-minus'
        };
        return icons[trend] || '';
    }

    getAvailabilityStatusClass(status: string): string {
        const classes: { [key: string]: string } = {
            'disponible': 'status-available',
            'indisponible': 'status-unavailable',
            'conges': 'status-vacation',
            'formation': 'status-training'
        };
        return classes[status] || '';
    }

    getUnreadNotificationsCount(): number {
        return this.notifications.filter(n => !n.read).length;
    }

    getHighImpactSuggestions(): AISuggestion[] {
        return this.suggestions.filter(s => s.impact === 'high');
    }
}