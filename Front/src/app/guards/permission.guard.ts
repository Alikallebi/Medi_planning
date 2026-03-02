import { Injectable } from '@angular/core';
import { CanActivate, ActivatedRouteSnapshot, Router } from '@angular/router';
import { AuthService } from '../demo/service/auth.service';

/**
 * Guard basé sur les permissions
 * Vérifie si l'utilisateur possède une permission spécifique
 * 
 * Utilisation dans le routing :
 * {
 *   path: 'admin',
 *   component: AdminComponent,
 *   canActivate: [PermissionGuard],
 *   data: { permission: 'canViewAdmin' }
 * }
 */
@Injectable({
  providedIn: 'root'
})
export class PermissionGuard implements CanActivate {

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  canActivate(route: ActivatedRouteSnapshot): boolean {
    const requiredPermission = route.data['permission'] as string;

    if (!requiredPermission) {
      console.warn('PermissionGuard: aucune permission spécifiée dans les données de la route');
      return true;
    }

    const hasPermission = this.authService.hasPermission(requiredPermission as any);

    if (hasPermission) {
      return true;
    }

    // Redirection vers une page d'accès refusé ou le dashboard
    this.router.navigate(['/access-denied']);
    return false;
  }
}
