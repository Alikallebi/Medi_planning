import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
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
    
    // Gestion de l'absence de planning
    hasPlanning = true;
    noPlanningMessage = '';
    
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
        this.hasPlanning = true; // Réinitialiser
        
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
                    
                    // Vérifier si le service a un planning
                    if (!data.planningOverview || (data.planningOverview.totalAssignments === 0 && data.stats.postesPourvus === 0)) {
                        console.log('⚠️ Aucun planning trouvé pour ce service');
                        this.hasPlanning = false;
                        this.noPlanningMessage = `Le service "${this.serviceLabel}" n'a pas encore créé son planning.`;
                        this.applyRealData(data);
                        this.isLoading = false;
                    } else {
                        this.hasPlanning = true;
                        this.applyRealData(data);
                        
                        // Charger le planning détaillé
                        this.loadPlanningDetails(actualServiceId || '1', this.serviceLabel);
                    }
                },
                error: (error) => {
                    console.error('❌ Erreur chargement dashboard, fallback vers mock:', error);
                    this.hasPlanning = true; // On a des données mock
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

    private loadPlanningDetails(serviceId: string, serviceName: string): void {
        console.log('🔵 Chargement du planning détaillé pour serviceId:', serviceId);
        
        // Calculer la date de début de semaine (lundi de la semaine en cours)
        const today = new Date();
        const dayOfWeek = today.getDay(); // 0 = dimanche, 1 = lundi, etc.
        const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek; // Aller au lundi
        const weekStart = new Date(today);
        weekStart.setDate(today.getDate() + diff);
        weekStart.setHours(0, 0, 0, 0);
        
        // Date de fin de semaine (dimanche)
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);
        weekEnd.setHours(23, 59, 59, 999);
        
        // Obtenir le filtre de périmètre
        const userContext = this.authService.getCurrentUser();
        const filter = this.perimeterService.getPerimeterFilter(userContext);
        
        this.dashboardService.getPlanningDataWithPerimeter(filter, serviceId, serviceName, weekStart, weekEnd)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (planningData) => {
                    console.log('✅ Planning détaillé reçu (avec périmètre):', planningData);
                    if (planningData) {
                        this.transformPlanningData(planningData);
                    }
                    this.isLoading = false;
                },
                error: (error) => {
                    console.error('❌ Erreur chargement planning détaillé:', error);
                    this.isLoading = false;
                }
            });
    }

    private transformPlanningData(planningData: any): void {
        console.log('🔄 Transformation du planning en vue grille...');
        
        // Créer une map pour le personnel
        const personnelMap = new Map<string, any>();
        planningData.personnel.forEach((p: any) => {
            personnelMap.set(p.id, p);
        });
        
        // Grouper les affectations par personnel
        const assignmentsByPersonnel = new Map<string, Map<number, any>>();
        
        planningData.assignments.forEach((assignment: any) => {
            if (!assignmentsByPersonnel.has(assignment.personnelId)) {
                assignmentsByPersonnel.set(assignment.personnelId, new Map());
            }
            assignmentsByPersonnel.get(assignment.personnelId)!.set(assignment.day, assignment);
        });
        
        // Construire les lignes du planning
        const rows: PlanningRow[] = [];
        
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
                    // Pas d'affectation = Repos
                    cells.push({ status: 'repos' });
                }
            }
            
            rows.push({
                id: personnelId,
                name: `${personnel.prenom} ${personnel.nom}`,
                role: personnel.poste || 'Personnel',
                specialty: personnel.specialite || '',
                cells: cells,
                stats: this.calculatePersonnelStats(cells)
            });
        });
        
        console.log('✅ Planning transformé:', rows.length, 'lignes');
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
     * Vérifie si le bouton "Créer un planning" doit être affiché
     * - Super admin, Admin GTA, Validateur RH : toujours visible
     * - Chef de service : visible uniquement si le service sélectionné est le leur
     */
    canShowCreatePlanningButton(): boolean {
        const userContext = this.authService.getCurrentUser();
        if (!userContext) {
            return false;
        }

        // Pour les rôles avec permission globale de création
        if (userContext.permissions.canCreatePlanning) {
            // Super-admin, admin-gta, validateur-rh ont toujours accès
            if (userContext.roleNormalized === 'super-admin' || 
                userContext.roleNormalized === 'admin-gta' || 
                userContext.roleNormalized === 'validateur-rh') {
                return true;
            }

            // Pour chef-service, vérifier si le service sélectionné est le leur
            if (userContext.roleNormalized === 'chef-service') {
                const selectedService = this.serviceSelectionService.getCurrentService();
                // Afficher le bouton seulement si le service sélectionné correspond au leur
                return selectedService !== null && 
                       userContext.serviceId !== undefined && 
                       selectedService.id === userContext.serviceId;
            }

            // Autres rôles avec canCreatePlanning (planificateur-urgence, superviseur-internes)
            return true;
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

        const baseDate = new Date(this.selectedDate);
        const currentDay = baseDate.getDay();
        const mondayOffset = currentDay === 0 ? -6 : 1 - currentDay;
        baseDate.setDate(baseDate.getDate() + mondayOffset + dayIndex);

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