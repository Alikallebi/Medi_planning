import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AuthService } from '../../../../demo/service/auth.service';
import { UserContext } from '../../models/user-context.model';
import { BlockedPlanning, DashboardStats, ValidatorPerformance } from '../../models';
import { NotificationService } from '../../services/notification.service';
import { WorkflowService } from '../../services/workflow.service';
import { WORKFLOW_MESSAGES } from '../../constants/messages';

@Component({
    selector: 'app-admin-dashboard',
    templateUrl: './admin-dashboard.component.html',
    styleUrls: ['./admin-dashboard.component.scss']
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
    isLoading = false;
    hasError = false;
    errorMessage = '';

    stats: DashboardStats | null = null;
    blockedPlannings: BlockedPlanning[] = [];
    validatorPerformance: ValidatorPerformance[] = [];

    lastUpdated: Date | null = null;
    isRefreshing = false;

    userContext: UserContext | null = null;
    private destroy$ = new Subject<void>();

    constructor(
        private readonly workflowService: WorkflowService,
        private readonly notification: NotificationService,
        private readonly authService: AuthService,
        private readonly router: Router
    ) {}

    ngOnInit(): void {
        this.authService.userContext$
            .pipe(takeUntil(this.destroy$))
            .subscribe(context => {
                this.userContext = context;
                if (!this.estAdministrateur) {
                    this.notification.error('Accès refusé : droits administrateur requis');
                    this.router.navigate(['/workflow/validation-inbox']);
                    return;
                }
            });

        this.loadDashboard();
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    get estAdministrateur(): boolean {
        if (!this.userContext) {
            return false;
        }

        const role = this.userContext.roleNormalized;
        return role === 'super-admin' || role === 'admin-gta';
    }

    get peutValiderDoffice(): boolean {
        return this.estAdministrateur && !!this.userContext?.permissions.canValidateFinal;
    }

    get peutReaffecter(): boolean {
        return this.estAdministrateur;
    }

    loadDashboard(): void {
        this.isLoading = true;
        this.hasError = false;
        this.errorMessage = '';

        this.workflowService.getAdminDashboardData().subscribe({
            next: (data) => {
                this.stats = data.stats;
                this.blockedPlannings = data.blocked;
                this.validatorPerformance = data.performance;
                this.lastUpdated = new Date();
                this.isLoading = false;
                this.isRefreshing = false;
            },
            error: () => {
                this.hasError = true;
                this.errorMessage = 'Impossible de charger le dashboard admin workflow.';
                this.isLoading = false;
                this.isRefreshing = false;
            }
        });
    }

    refresh(): void {
        this.isRefreshing = true;
        this.loadDashboard();
    }

    onRelancer(planning: BlockedPlanning): void {
        this.workflowService.relancerValidateur(planning.id).subscribe({
            next: () => this.notification.info(`Relance envoyée à ${planning.bloqueChez}`),
            error: () => this.notification.error('Erreur lors de la relance')
        });
    }

    onReaffecter(planning: BlockedPlanning): void {
        const saisie = window.prompt('ID du nouveau validateur :');
        const validateurId = Number(saisie);
        if (!Number.isFinite(validateurId) || validateurId <= 0) {
            return;
        }

        this.workflowService.reaffecterValidation(planning.id, validateurId).subscribe({
            next: () => {
                this.notification.success('Validation réaffectée');
                this.refresh();
            },
            error: () => this.notification.error('Erreur lors de la réaffectation')
        });
    }

    onValiderDOffice(planning: BlockedPlanning): void {
        this.workflowService.validerDoffice(planning.id, 'Validation d’office depuis dashboard admin').subscribe({
            next: () => {
                this.notification.success(WORKFLOW_MESSAGES.SUCCESS.APPROBATION);
                this.refresh();
            },
            error: () => this.notification.error(WORKFLOW_MESSAGES.ERROR.VALIDATION)
        });
    }

    retry(): void {
        this.loadDashboard();
    }
}
