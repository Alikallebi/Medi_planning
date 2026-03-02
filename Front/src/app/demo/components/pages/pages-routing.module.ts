import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';

@NgModule({
  imports: [
    RouterModule.forChild([
      { path: 'utilisateurs', loadChildren: () => import('./utilisateur/staff.module').then(m => m.StaffModule) },
      { path: 'utilisateurs/:id', loadChildren: () => import('./user-detail/user-detail.module').then(m => m.UserDetailModule) },
      { path: 'user-detail', loadChildren: () => import('./user-detail/user-detail.module').then(m => m.UserDetailModule) },
      { path: 'services', loadChildren: () => import('./services/services.module').then(m => m.ServicesModule) },
      { path: 'poste', loadChildren: () => import('./poste/poste.module').then(m => m.PosteModule) },
      { path: 'timeline', loadChildren: () => import('./timeline/timelinedemo.module').then(m => m.TimelineDemoModule) },
      { path: 'pole', loadChildren: () => import('./pole/pole.module').then(m => m.PoleModule) },
      { path: 'equipe', redirectTo: 'pole', pathMatch: 'full' },
      { path: 'regles', loadChildren: () => import('./regles/regles.module').then(m => m.ReglesModule) },
      { path: 'workflow-config', loadChildren: () => import('./workflow-config/workflow-config.module').then(m => m.WorkflowConfigModule) },
      { path: 'planning', loadChildren: () => import('./planning/planning.module').then(m => m.PlanningModule) },
      { path: 'ressource', loadChildren: () => import('./ressource/ressource.module').then(m => m.RessourceModule) },
      { path: 'competence', loadChildren: () => import('./competence/competence.module').then(m => m.CompetenceModule) },
      { path: 'categorie', loadChildren: () => import('./categorie/categorie.module').then(m => m.CategorieModule) },
      { path: 'indisponibilite', loadChildren: () => import('./indisponibilite/indisponibilite.module').then(m => m.IndisponibiliteModule) },
      { path: 'etat', loadChildren: () => import('./etat/etat.module').then(m => m.EtatModule) },
      { path: 'contexte', loadChildren: () => import('./contexte/contexte.module').then(m => m.ContexteModule) },
      { path: 'groupes', loadChildren: () => import('./groupes/groupes.module').then(m => m.GroupesModule) },
      { path: 'roles-permissions', loadChildren: () => import('./roles-permissions/roles-permissions.module').then(m => m.RolesPermissionsModule) },
      { path: 'champs-personnalises', loadChildren: () => import('./champs-personnalises/champs-personnalises.module').then(m => m.ChampsPersonnalisesModule) },
      { path: 'notifications', loadChildren: () => import('./notifications/notifications.module').then(m => m.NotificationsModule) },
      { path: 'historique', loadChildren: () => import('./historique/historique.module').then(m => m.HistoriqueModule) }
    ])
  ],
  exports: [RouterModule]
})
export class PagesRoutingModule { }
