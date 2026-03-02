import { Component, ElementRef } from '@angular/core';
import { Router } from '@angular/router';
import { UserService } from '../demo/service/staff.service';

interface SidebarItem {
    label: string;
    icon: string;
    route?: string;
    children?: SidebarItem[];
    open?: boolean;
}

@Component({
    selector: 'app-sidebar',
    templateUrl: './app.sidebar.component.html',
    styleUrls: ['./app.sidebar.component.css']
})
export class AppSidebarComponent {
    isCollapsed = false;

    mainNavigation: SidebarItem[] = [
        { label: 'Tableau de bord', icon: 'pi pi-home', route: '/dashboard' },
        { label: 'Planning', icon: 'pi pi-calendar', route: '/pages/planning' },
        
        { label: 'Personnel', icon: 'pi pi-id-card', route: '/pages/utilisateurs' }
    ];

    dataManagement: SidebarItem[] = [
        {
            label: 'Workflow & Validation',
            icon: 'pi pi-check-circle',
            open: false,
            children: [
                { label: 'Boîte de validation', icon: 'pi pi-inbox', route: '/workflow/validation-inbox' },
                { label: 'Tableau de bord Admin', icon: 'pi pi-chart-bar', route: '/workflow/admin-dashboard' },
                { label: 'Piste d\'audit', icon: 'pi pi-file-edit', route: '/workflow/audit-trail' }
            ]
        },
        {
            label: 'Référentiel clinique',
            icon: 'pi pi-database',
            open: true,
            children: [
                { label: 'Services médicaux', icon: 'pi pi-building', route: '/pages/services' },
                
                { label: 'Équipes', icon: 'pi pi-users', route: '/pages/pole' },
                { label: 'Ressources', icon: 'pi pi-briefcase', route: '/pages/ressource' },
                { label: 'Compétences', icon: 'pi pi-star', route: '/pages/competence' },
                { label: 'Postes de travail', icon: 'pi pi-clock', route: '/pages/poste' }
            ]
        },
        {
            label: 'Planification',
            icon: 'pi pi-calendar-plus',
            open: false,
            children: [
                { label: 'Règles de planification', icon: 'pi pi-sliders-h', route: '/pages/regles' },
                { label: 'Workflows', icon: 'pi pi-share-alt', route: '/pages/workflow-config' },
                { label: 'Catégories', icon: 'pi pi-list', route: '/pages/categorie' }
            ]
        },
        {
            label: 'Administration',
            icon: 'pi pi-shield',
            open: false,
            children: [
                { label: 'Utilisateurs', icon: 'pi pi-user', route: '/pages/utilisateurs' },
                { label: 'Détail utilisateur', icon: 'pi pi-id-card', route: '/pages/user-detail' },
                { label: 'Rôles & permissions', icon: 'pi pi-lock', route: '/pages/roles-permissions' },
                { label: 'Groupes', icon: 'pi pi-users', route: '/pages/groupes' },
                { label: 'Champs personnalisés', icon: 'pi pi-pencil', route: '/pages/champs-personnalises' }
            ]
        }
    ];

    toolsNavigation: SidebarItem[] = [
        { label: 'Notifications', icon: 'pi pi-bell', route: '/pages/notifications' },
        { label: 'Historique', icon: 'pi pi-history', route: '/pages/historique' },
        { label: 'Rapports', icon: 'pi pi-chart-line', route: '/uikit/charts' }
    ];

    footerNavigation: SidebarItem[] = [
        { label: 'Aide', icon: 'pi pi-question-circle', route: '/pages/support' },
        { label: 'Paramètres', icon: 'pi pi-cog', route: '/pages/settings' }
    ];

    constructor(
        private readonly router: Router,
        private readonly userService: UserService,
        public readonly el: ElementRef
    ) {}

    toggleSidebar(): void {
        this.isCollapsed = !this.isCollapsed;
    }

    toggleGroup(item: SidebarItem): void {
        if (!item.children) {
            return;
        }
        item.open = !item.open;
    }

    navigate(item: SidebarItem): void {
        if (item.route) {
            this.router.navigate([item.route]);
        }
    }

    logout(): void {
        this.userService.logout();
        this.router.navigate(['/auth/login']);
    }
}
