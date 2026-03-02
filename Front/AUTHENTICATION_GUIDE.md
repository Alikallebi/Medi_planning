# Guide d'utilisation du service d'authentification enrichi

## Vue d'ensemble

Le service `AuthService` fournit une gestion complète de l'authentification et des permissions utilisateur basée sur le modèle `UserContext`.

## Fichiers concernés

- **Service principal** : `src/app/demo/service/auth.service.ts`
- **Modèle** : `src/app/features/workflow/models/user-context.model.ts`
- **Guards** : 
  - `src/app/auth.guard.ts` (authentification basique)
  - `src/app/guards/permission.guard.ts` (basé sur les permissions)
  - `src/app/guards/role.guard.ts` (basé sur les rôles)

---

## 1. Utilisation dans les composants TypeScript

### Injection du service

```typescript
import { AuthService } from 'src/app/demo/service/auth.service';

export class MonComposant {
  constructor(private authService: AuthService) {}
}
```

### Accès au contexte utilisateur (Observable)

```typescript
ngOnInit() {
  this.authService.userContext$.subscribe(context => {
    if (context) {
      console.log('Utilisateur connecté:', context.nomComplet);
      console.log('Rôle:', context.roleNormalized);
      console.log('Permissions:', context.permissions);
    } else {
      console.log('Aucun utilisateur connecté');
    }
  });
}
```

### Accès synchrone au contexte (snapshot)

```typescript
submit() {
  const user = this.authService.getCurrentUser();
  if (user) {
    console.log('ID utilisateur:', user.id);
    console.log('Service:', user.serviceNom);
  }
}
```

### Vérification des permissions

```typescript
canEditPlanning() {
  return this.authService.hasPermission('canCreatePlanning');
}

canValidate() {
  return this.authService.hasPermission('canValidate');
}

canAccessAdmin() {
  return this.authService.hasPermission('canViewAdmin');
}
```

### Vérification des rôles

```typescript
isAdmin() {
  return this.authService.isInRole(['super-admin', 'admin-gta']);
}

isChef() {
  return this.authService.isInRole(['chef-service', 'chef-pole']);
}
```

### Accès au périmètre utilisateur

```typescript
getMyServiceId() {
  return this.authService.getUserServiceId();
}

getMyPoleId() {
  return this.authService.getUserPoleId();
}

// Vérifier si l'utilisateur peut accéder à un planning spécifique
canAccessThisPlanning(planning: any) {
  return this.authService.canAccessPlanning(
    planning.serviceId,
    planning.poleId
  );
}
```

### Rafraîchir le contexte

```typescript
updateProfile() {
  // Après modification du profil utilisateur
  this.authService.refreshUserContext().subscribe({
    next: (context) => {
      console.log('Contexte rafraîchi', context);
    },
    error: (err) => {
      console.error('Erreur lors du rafraîchissement', err);
    }
  });
}
```

---

## 2. Utilisation dans les templates HTML

### Affichage conditionnel basé sur les permissions

```html
<!-- Bouton visible uniquement si l'utilisateur peut valider -->
<button 
  *ngIf="authService.hasPermission('canValidate')"
  (click)="valider()">
  Valider
</button>

<!-- Section admin visible uniquement pour les administrateurs -->
<section *ngIf="authService.hasPermission('canViewAdmin')">
  <h3>Administration</h3>
  <!-- ... -->
</section>
```

### Affichage conditionnel basé sur les rôles

```html
<!-- Menu visible uniquement pour les chefs -->
<nav *ngIf="authService.isInRole(['chef-service', 'chef-pole'])">
  <a routerLink="/mes-plannings">Mes plannings</a>
</nav>

<!-- Badge super-admin -->
<span 
  *ngIf="authService.isInRole(['super-admin'])"
  class="badge-admin">
  Super Admin
</span>
```

### Affichage des informations utilisateur

```html
<!-- Avec l'observable -->
<div *ngIf="authService.userContext$ | async as user">
  <p>Bonjour {{ user.nomComplet }}</p>
  <p>Service : {{ user.serviceNom }}</p>
  <p>Rôle : {{ user.role }}</p>
</div>

<!-- Avec la méthode synchrone -->
<div *ngIf="authService.getCurrentUser() as user">
  <span>{{ user.email }}</span>
</div>
```

### Désactivation conditionnelle

```html
<!-- Bouton désactivé si l'utilisateur n'a pas la permission -->
<button 
  [disabled]="!authService.hasPermission('canCreatePlanning')"
  (click)="creerPlanning()">
  Créer un planning
</button>
```

---

## 3. Utilisation dans les Guards (routing)

### Guard basique (authentification)

```typescript
// Dans app-routing.module.ts
import { AuthGuard } from './auth.guard';

const routes: Routes = [
  {
    path: 'dashboard',
    component: DashboardComponent,
    canActivate: [AuthGuard]  // Vérifie que l'utilisateur est connecté
  }
];
```

### Guard basé sur les permissions

```typescript
import { PermissionGuard } from './guards/permission.guard';

const routes: Routes = [
  {
    path: 'admin',
    component: AdminComponent,
    canActivate: [PermissionGuard],
    data: { permission: 'canViewAdmin' }  // Permission requise
  },
  {
    path: 'validation',
    component: ValidationComponent,
    canActivate: [PermissionGuard],
    data: { permission: 'canValidate' }
  }
];
```

### Guard basé sur les rôles

```typescript
import { RoleGuard } from './guards/role.guard';

const routes: Routes = [
  {
    path: 'admin',
    component: AdminComponent,
    canActivate: [RoleGuard],
    data: { roles: ['super-admin', 'admin-gta'] }  // Rôles autorisés
  },
  {
    path: 'chef-space',
    component: ChefSpaceComponent,
    canActivate: [RoleGuard],
    data: { roles: ['chef-service', 'chef-pole'] }
  }
];
```

### Combinaison de guards

```typescript
const routes: Routes = [
  {
    path: 'admin/audit',
    component: AuditComponent,
    canActivate: [AuthGuard, PermissionGuard],
    data: { permission: 'canViewAudit' }
  }
];
```

---

## 4. Exemple complet : Composant de validation

```typescript
import { Component, OnInit } from '@angular/core';
import { AuthService } from 'src/app/demo/service/auth.service';
import { UserContext } from 'src/app/features/workflow/models/user-context.model';

@Component({
  selector: 'app-validation-detail',
  templateUrl: './validation-detail.component.html'
})
export class ValidationDetailComponent implements OnInit {
  userContext: UserContext | null = null;
  canAct = false;

  constructor(private authService: AuthService) {}

  ngOnInit() {
    // S'abonner au contexte utilisateur
    this.authService.userContext$.subscribe(context => {
      this.userContext = context;
      this.updatePermissions();
    });
  }

  private updatePermissions() {
    // Calculer si l'utilisateur peut agir
    this.canAct = this.authService.hasPermission('canValidate');
  }

  approuver() {
    if (!this.canAct) {
      alert('Vous n\'avez pas la permission de valider');
      return;
    }

    const userId = this.authService.getUserId();
    // Appel API avec userId...
  }

  rejeter() {
    if (!this.canAct) {
      alert('Vous n\'avez pas la permission de rejeter');
      return;
    }

    // Logique de rejet...
  }
}
```

Template correspondant :

```html
<section class="validation-detail">
  <h2>Validation du planning</h2>

  <!-- Affichage du contexte utilisateur -->
  <div *ngIf="userContext" class="user-info">
    <p>Connecté en tant que : <strong>{{ userContext.nomComplet }}</strong></p>
    <p>Rôle : {{ userContext.role }}</p>
    <p>Service : {{ userContext.serviceNom || 'N/A' }}</p>
  </div>

  <!-- Actions conditionnelles -->
  <div class="actions">
    <button 
      type="button"
      class="btn btn-approve"
      [disabled]="!canAct"
      (click)="approuver()">
      ✓ Approuver
    </button>

    <button 
      type="button"
      class="btn btn-reject"
      [disabled]="!canAct"
      (click)="rejeter()">
      ✗ Rejeter
    </button>
  </div>

  <!-- Message si pas de permission -->
  <p *ngIf="!canAct" class="warning">
    Vous n'avez pas les permissions nécessaires pour valider ce planning.
  </p>
</section>
```

---

## 5. API Backend attendue

### Endpoint idéal (prioritaire)

```
GET /api/users/{id}/context
```

**Réponse JSON :**

```json
{
  "id": 1247,
  "nom": "DUPONT",
  "prenom": "Jean",
  "email": "jean.dupont@clinisys.com",
  "role": "Chef de Service",
  "service_id": 1,
  "service_nom": "Cardiologie",
  "pole_id": 2,
  "pole_nom": "Pôle Médecine",
  "equipe_id": 5,
  "equipe_nom": "Équipe A",
  "actif": 1,
  "last_login": "2026-02-25T14:30:00Z"
}
```

### Endpoint de fallback (existant)

```
GET /api/staff/{id}
```

Le service utilise automatiquement cet endpoint si `/api/users/{id}/context` n'existe pas.

### Endpoint de login

```
POST /api/auth/login
```

**Corps de la requête :**

```json
{
  "email": "jean.dupont@clinisys.com",
  "password": "motdepasse123"
}
```

**Réponse :**

```json
{
  "id": 1247,
  "email": "jean.dupont@clinisys.com",
  "role": "Chef de Service",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

---

## 6. Permissions disponibles

Voici les permissions définies dans le modèle `UserContext` :

| Permission | Description |
|------------|-------------|
| `canValidate` | Peut valider un planning |
| `canConfigure` | Peut configurer l'application |
| `canViewAdmin` | Accès à l'espace admin |
| `canViewAudit` | Accès aux logs d'audit |
| `canValidateFinal` | Validation finale (super-admin) |
| `canCreatePlanning` | Peut créer un planning |
| `canComment` | Peut commenter |
| `canAttachFiles` | Peut joindre des fichiers |

---

## 7. Rôles disponibles

| Rôle normalisé | Variantes acceptées |
|----------------|---------------------|
| `super-admin` | SUPER_ADMIN, SUPER-ADMIN, Super Admin |
| `admin-gta` | ADMIN_GTA, ADMIN-GTA, Admin GTA |
| `chef-service` | CHEF_DE_SERVICE, Chef de Service |
| `chef-pole` | CHEF_DE_POLE, Chef de Pôle |
| `validateur-rh` | VALIDATEUR_RH, Validateur RH |
| `planificateur-urgence` | PLANIFICATEUR_URGENCE, Planificateur urgence |
| `superviseur-internes` | SUPERVISEUR_INTERNES, Superviseur internes |
| `staff` | STAFF, staff, Staff |

---

## 8. Déconnexion

```typescript
logout() {
  this.authService.logout();
  this.router.navigate(['/auth/login']);
}
```

---

## 9. Gestion du cycle de vie

### Au démarrage de l'application

Le service charge automatiquement le contexte utilisateur si un token existe dans le localStorage.

### Après login

Le contexte est automatiquement chargé après un login réussi.

### En cas d'erreur API

Si l'API n'est pas disponible, le service crée un contexte minimal depuis les données du localStorage.

---

## 10. Bonnes pratiques

✅ **À faire :**
- Utiliser `userContext$` (observable) dans les composants pour réagir aux changements
- Utiliser `getCurrentUser()` pour les accès ponctuels synchrones
- Vérifier les permissions avec `hasPermission()` plutôt que de vérifier manuellement le rôle
- Utiliser les Guards pour protéger les routes

❌ **À ne pas faire :**
- Ne pas accéder directement au localStorage pour le rôle
- Ne pas dupliquer la logique de permissions dans les composants
- Ne pas oublier de se désabonner des observables (utiliser `async` pipe ou `takeUntil`)

---

## 11. Migration depuis l'ancien code

### Avant

```typescript
const role = localStorage.getItem('role');
if (role === 'SUPER_ADMIN' || role === 'CHEF_DE_SERVICE') {
  // Logique...
}
```

### Après

```typescript
if (this.authService.isInRole(['super-admin', 'chef-service'])) {
  // Logique...
}
```

---

## Support et documentation

Pour plus d'informations, consulter :
- `user-context.model.ts` : Définition complète du modèle
- `auth.service.ts` : Documentation inline des méthodes
- Guards : Exemples d'utilisation dans le routing

