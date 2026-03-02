import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ServiceSelectionService, ServiceMedicalSimple } from '../demo/service/service-selection.service';
import { AuthService } from '../demo/service/auth.service';
import { NotificationHubService, WorkflowNotification } from '../demo/service/notification-hub.service';

interface TopbarNotification {
    id: string;
    type: 'info' | 'warning' | 'success' | 'urgent';
    title: string;
    description: string;
    timeAgo: string;
    read: boolean;
}

@Component({
    selector: 'app-topbar',
    templateUrl: './app.topbar.component.html',
    styleUrls: ['./app.topbar.component.css']
})
export class AppTopBarComponent implements OnInit, OnDestroy {
    currentService: ServiceMedicalSimple | null = null;
    availableServices: ServiceMedicalSimple[] = [];
    filteredServices: ServiceMedicalSimple[] = [];
    serviceSearch = '';

    serviceDropdownOpen = false;
    profileMenuOpen = false;
    notificationsPanelOpen = false;

    notifications: TopbarNotification[] = [];
    workflowNotifications: WorkflowNotification[] = [];
    unreadNotificationCount = 0;

    private readonly destroy$ = new Subject<void>();

    constructor(
        private readonly router: Router,
        public readonly serviceSelectionService: ServiceSelectionService,
        private readonly authService: AuthService,
        private readonly notificationHub: NotificationHubService
    ) {}

    ngOnInit(): void {
        this.serviceSelectionService.currentService$
            .pipe(takeUntil(this.destroy$))
            .subscribe(service => {
                console.log('🟢 Topbar: Service courant changé:', service);
                this.currentService = service;
            });

        this.serviceSelectionService.services$
            .pipe(takeUntil(this.destroy$))
            .subscribe(services => {
                console.log('🟢 Topbar: Services chargés:', services.length);
                this.availableServices = services;
                this.filteredServices = services;
            });

        // Attendre que le contexte utilisateur soit chargé avant de démarrer le polling notifications
        this.authService.getUserContext()
            .pipe(takeUntil(this.destroy$))
            .subscribe(userContext => {
                if (userContext && userContext.id) {
                    const userId = userContext.id.toString();
                    console.log('🔔 [Topbar] UserId prêt pour notifications:', userId);
                    this.notificationHub.startPolling(userId, 30000);

                    this.notificationHub.notifications$
                        .pipe(takeUntil(this.destroy$))
                        .subscribe(notifications => {
                            console.log('🔔 [Topbar] Notifications reçues:', notifications.length, notifications);
                            this.workflowNotifications = notifications;
                            this.notifications = this.convertWorkflowNotificationsToTopbar(notifications);
                        });

                    this.notificationHub.unreadCount$
                        .pipe(takeUntil(this.destroy$))
                        .subscribe(count => {
                            console.log('🔔 [Topbar] Unread count:', count);
                            this.unreadNotificationCount = count;
                        });
                } else {
                    console.warn('⚠️ [Topbar] Contexte utilisateur non chargé, notifications non démarrées');
                }
            });
    }

    toggleServiceDropdown(event: MouseEvent): void {
        event.stopPropagation();
        this.serviceDropdownOpen = !this.serviceDropdownOpen;
        if (this.serviceDropdownOpen) {
            this.profileMenuOpen = false;
        }
    }

    selectService(service: ServiceMedicalSimple): void {
        console.log('🟢 Topbar: Sélection du service', service.nom);
        this.serviceSelectionService.setCurrentServiceObject(service);
        this.serviceDropdownOpen = false;
    }

    onSearchServices(value: string): void {
        this.serviceSearch = value;
        this.serviceSelectionService.searchServices(this.serviceSearch)
            .pipe(takeUntil(this.destroy$))
            .subscribe(services => {
                this.filteredServices = services;
            });
    }

    toggleFavorite(service: ServiceMedicalSimple, event: MouseEvent): void {
        event.stopPropagation();
        this.serviceSelectionService.toggleFavorite(service.id);
    }

    toggleNotificationsPanel(event: MouseEvent): void {
        event.stopPropagation();
        this.notificationsPanelOpen = !this.notificationsPanelOpen;
        this.profileMenuOpen = false;
        this.serviceDropdownOpen = false;
    }

    markAllAsRead(): void {
        const userId = this.getUserId();
        if (userId) {
            this.notificationHub.markAllAsRead(userId).subscribe();
        }
    }

    onNotificationClick(notification: TopbarNotification): void {
        const workflowNotif = this.workflowNotifications.find(n => n.id === notification.id);
        if (workflowNotif && !workflowNotif.isRead) {
            const userId = this.getUserId();
            if (userId) {
                this.notificationHub.markAsRead(workflowNotif.id, userId).subscribe();
            }
        }

        // Naviguer vers la page de validation
        if (workflowNotif?.actionUrl) {
            this.router.navigate([workflowNotif.actionUrl]);
            this.notificationsPanelOpen = false;
        }
    }

    private getUserId(): string | null {
        const userContext = this.authService.getCurrentUser();
        if (userContext?.id) {
            return userContext.id.toString();
        }
        return localStorage.getItem('userId');
    }

    private convertWorkflowNotificationsToTopbar(workflowNotifs: WorkflowNotification[]): TopbarNotification[] {
        return workflowNotifs.map(wn => ({
            id: wn.id,
            type: this.getNotificationTypeFromWorkflow(wn.type),
            title: this.getNotificationTitle(wn.type),
            description: wn.message,
            timeAgo: this.getTimeAgo(wn.createdAt),
            read: wn.isRead
        }));
    }

    private getNotificationTypeFromWorkflow(type: WorkflowNotification['type']): TopbarNotification['type'] {
        const mapping: Record<WorkflowNotification['type'], TopbarNotification['type']> = {
            WORKFLOW_SUBMITTED: 'warning',
            WORKFLOW_APPROVED: 'success',
            WORKFLOW_REJECTED: 'urgent',
            WORKFLOW_REMINDER: 'info',
            VERSION_CREATED: 'info',
            WORKFLOW_MODIFICATION_REQUESTED: 'warning'
        };
        return mapping[type] || 'info';
    }

    private getNotificationTitle(type: WorkflowNotification['type']): string {
        const mapping: Record<WorkflowNotification['type'], string> = {
            WORKFLOW_SUBMITTED: 'Nouveau planning soumis',
            WORKFLOW_APPROVED: 'Planning approuvé',
            WORKFLOW_REJECTED: 'Planning rejeté',
            WORKFLOW_REMINDER: 'Rappel',
            VERSION_CREATED: 'Nouvelle version',
            WORKFLOW_MODIFICATION_REQUESTED: 'Modification demandée'
        };
        return mapping[type] || 'Notification';
    }

    private getTimeAgo(dateString: string): string {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'À l\'instant';
        if (diffMins < 60) return `Il y a ${diffMins} min`;
        if (diffHours < 24) return `Il y a ${diffHours} h`;
        if (diffDays === 1) return 'Hier';
        return `Il y a ${diffDays} j`;
    }

    toggleProfileMenu(event: MouseEvent): void {
        event.stopPropagation();
        this.profileMenuOpen = !this.profileMenuOpen;
        this.notificationsPanelOpen = false;
        this.serviceDropdownOpen = false;
    }

    goHome(): void {
        this.router.navigate(['/dashboard']);
    }

    goToProfile(): void {
        this.router.navigate(['/pages/mon-profil']);
        this.profileMenuOpen = false;
    }

    goToAccountSettings(): void {
        this.router.navigate(['/pages/parametres-compte']);
        this.profileMenuOpen = false;
    }

    goToHelp(): void {
        this.router.navigate(['/pages/support']);
        this.profileMenuOpen = false;
    }

    logout(): void {
        localStorage.removeItem('token');
        this.router.navigate(['/auth/login']);
    }

    get unreadCount(): number {
        return this.unreadNotificationCount;
    }

    getNotificationIcon(type: TopbarNotification['type']): string {
        const mapping: Record<TopbarNotification['type'], string> = {
            info: 'pi pi-info-circle',
            warning: 'pi pi-exclamation-triangle',
            success: 'pi pi-check-circle',
            urgent: 'pi pi-bolt'
        };
        return mapping[type];
    }

    getProfileInitials(): string {
        const userContext = this.authService.getCurrentUser();
        if (userContext?.prenom && userContext?.nom) {
            return `${userContext.prenom.charAt(0)}${userContext.nom.charAt(0)}`.toUpperCase();
        }
        // Fallback to localStorage if context not loaded yet
        const firstName = localStorage.getItem('prenom') || 'M';
        const lastName = localStorage.getItem('nom') || 'P';
        return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
    }

    getUserName(): string {
        const userContext = this.authService.getCurrentUser();
        if (userContext?.nomComplet) {
            return userContext.nomComplet;
        }
        // Fallback to localStorage if context not loaded yet
        const firstName = localStorage.getItem('prenom') || 'Médecin';
        const lastName = localStorage.getItem('nom') || 'Utilisateur';
        return `${firstName} ${lastName}`;
    }

    getUserEmail(): string {
        const userContext = this.authService.getCurrentUser();
        if (userContext?.email) {
            return userContext.email;
        }
        return localStorage.getItem('email') || 'support@mediplan.local';
    }

    getUserRole(): string {
        const userContext = this.authService.getCurrentUser();
        if (!userContext?.role) return '';
        
        // Format role name for display
        const roleMapping: Record<string, string> = {
            'super-admin': 'Super Admin',
            'admin-gta': 'Admin GTA',
            'validateur-rh': 'Validateur RH',
            'chef-pole': 'Chef de Pôle',
            'chef-service': 'Chef de Service',
            'chef-equipe': 'Chef d\'Équipe',
            'staff': 'Personnel'
        };
        
        return roleMapping[userContext.role] || userContext.role;
    }

    getUserService(): string {
        const userContext = this.authService.getCurrentUser();
        if (!userContext?.serviceNom) return 'Non assigné';
        return userContext.serviceNom;
    }

    getUserServiceId(): number | null {
        const userContext = this.authService.getCurrentUser();
        return userContext?.serviceId || null;
    }

    canAccessServiceDropdown(): boolean {
        const userContext = this.authService.getCurrentUser();
        if (!userContext?.role) return false;
        
        // Only super-admin, admin-gta, and validateur-rh can see service dropdown
        const allowedRoles = ['super-admin', 'admin-gta', 'validateur-rh'];
        return allowedRoles.includes(userContext.role);
    }

    @HostListener('document:click')
    closeAllPopovers(): void {
        this.serviceDropdownOpen = false;
        this.profileMenuOpen = false;
        this.notificationsPanelOpen = false;
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
