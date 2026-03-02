# Exemple d'intégration dans validation-detail.component.ts

Ce fichier montre comment intégrer le nouveau `AuthService` dans le composant `validation-detail`.

## Code TypeScript (.ts)

```typescript
import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from 'src/app/demo/service/auth.service';
import { UserContext } from 'src/app/features/workflow/models/user-context.model';

@Component({
  selector: 'app-validation-detail',
  templateUrl: './validation-detail.component.html',
  styleUrls: ['./validation-detail.component.scss']
})
export class ValidationDetailComponent implements OnInit, OnDestroy {
  // Contexte utilisateur
  userContext: UserContext | null = null;
  
  // Permissions calculées
  canAct = false;
  canValidate = false;
  canComment = false;
  canAttachFiles = false;
  
  // Labels pour l'affichage
  createdByLabel = '';
  createdAtLabel = '';
  statusLabel = '';
  derniereActionLabel = '';
  planningTitle = '';
  
  // Données du planning et de la validation
  planning: any;
  validationStatus: any;
  historique: any[] = [];
  etapes: any[] = [];
  etapeActuelle = 0;
  comments: any[] = [];
  attachments: any[] = [];
  
  // États de chargement
  isLoading = true;
  hasError = false;
  errorMessage = '';
  isCommentsLoading = false;
  commentsHasError = false;
  commentsErrorMessage = '';
  isAttachmentsLoading = false;
  attachmentsHasError = false;
  attachmentsErrorMessage = '';
  isActionLoading = false;
  isCommentSubmitting = false;
  isAttachmentUploading = false;
  
  // Actions
  actionComment = '';
  
  // Modales
  showApprobationModal = false;
  showRejetModal = false;
  showDemandeModal = false;
  
  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    // S'abonner au contexte utilisateur
    this.authService.userContext$
      .pipe(takeUntil(this.destroy$))
      .subscribe(context => {
        this.userContext = context;
        this.updatePermissions();
      });

    // Charger les données
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * Met à jour les permissions en fonction du contexte utilisateur
   */
  private updatePermissions(): void {
    if (!this.userContext) {
      this.canAct = false;
      this.canValidate = false;
      this.canComment = false;
      this.canAttachFiles = false;
      return;
    }

    // Vérifier les permissions
    this.canValidate = this.authService.hasPermission('canValidate');
    this.canComment = this.authService.hasPermission('canComment');
    this.canAttachFiles = this.authService.hasPermission('canAttachFiles');

    // Vérifier si l'utilisateur peut agir sur CE planning spécifique
    if (this.planning) {
      const hasAccessToPlanning = this.authService.canAccessPlanning(
        this.planning.serviceId,
        this.planning.poleId
      );
      
      // L'utilisateur peut agir s'il a la permission ET l'accès au périmètre
      this.canAct = this.canValidate && hasAccessToPlanning;
    } else {
      this.canAct = this.canValidate;
    }
  }

  /**
   * Charge les données du planning et de la validation
   */
  private loadData(): void {
    const validationId = this.route.snapshot.params['id'];
    
    this.isLoading = true;
    this.hasError = false;

    // Simuler le chargement des données
    // TODO: Remplacer par un vrai appel API
    setTimeout(() => {
      this.planning = {
        id: 1,
        titre: 'Planning Janvier 2026',
        serviceName: 'Cardiologie',
        serviceId: 1,
        poleId: 2,
        lockVersion: 3,
        createdBy: 'Dr. Martin',
        createdAt: '2026-01-15T10:00:00Z'
      };

      this.validationStatus = {
        status: 'EN_ATTENTE',
        etapeActuelle: 2,
        derniereAction: 'Validation Étape 1 par Chef Service',
        derniereActionDate: '2026-01-20T14:30:00Z'
      };

      this.etapes = [
        { order: 1, label: 'Chef Service', validated: true },
        { order: 2, label: 'Chef Pôle', validated: false },
        { order: 3, label: 'DRH', validated: false }
      ];

      this.etapeActuelle = this.validationStatus.etapeActuelle;
      this.statusLabel = this.getStatusLabel(this.validationStatus.status);
      this.createdByLabel = this.planning.createdBy;
      this.createdAtLabel = this.formatDate(this.planning.createdAt);
      this.planningTitle = this.planning.titre;
      this.derniereActionLabel = this.validationStatus.derniereAction;

      this.isLoading = false;
      
      // Recalculer les permissions maintenant que le planning est chargé
      this.updatePermissions();

      // Charger les commentaires et pièces jointes
      this.loadComments();
      this.loadAttachments();
    }, 1000);
  }

  /**
   * Charge les commentaires
   */
  private loadComments(): void {
    this.isCommentsLoading = true;
    this.commentsHasError = false;

    // TODO: Appel API réel
    setTimeout(() => {
      this.comments = [
        {
          id: 1,
          author: 'Dr. Martin',
          authorRole: 'Chef Service',
          content: 'Planning validé pour l\'étape 1',
          createdAt: '2026-01-20T14:30:00Z'
        }
      ];
      this.isCommentsLoading = false;
    }, 500);
  }

  /**
   * Charge les pièces jointes
   */
  private loadAttachments(): void {
    this.isAttachmentsLoading = true;
    this.attachmentsHasError = false;

    // TODO: Appel API réel
    setTimeout(() => {
      this.attachments = [];
      this.isAttachmentsLoading = false;
    }, 500);
  }

  /**
   * Ouvre la modale d'approbation
   */
  ouvrirModalApprobation(): void {
    if (!this.canAct) {
      alert('Vous n\'avez pas les permissions nécessaires pour valider ce planning');
      return;
    }
    this.showApprobationModal = true;
  }

  /**
   * Ouvre la modale de rejet
   */
  ouvrirModalRejet(): void {
    if (!this.canAct) {
      alert('Vous n\'avez pas les permissions nécessaires pour rejeter ce planning');
      return;
    }
    this.showRejetModal = true;
  }

  /**
   * Ouvre la modale de demande de modification
   */
  ouvrirModalDemandeModification(): void {
    if (!this.canAct) {
      alert('Vous n\'avez pas les permissions nécessaires pour demander une modification');
      return;
    }
    this.showDemandeModal = true;
  }

  /**
   * Confirme l'approbation
   */
  onApprobationConfirm(data: any): void {
    if (!this.userContext) {
      alert('Erreur : contexte utilisateur non disponible');
      return;
    }

    this.isActionLoading = true;

    // Construire la requête avec le contexte utilisateur
    const payload = {
      planningId: this.planning.id,
      validateurId: this.userContext.id,
      validateurNom: this.userContext.nomComplet,
      validateurRole: this.userContext.roleNormalized,
      etape: this.etapeActuelle,
      action: 'APPROUVE',
      commentaire: data.commentaire || this.actionComment,
      date: new Date().toISOString()
    };

    console.log('Approbation avec contexte:', payload);

    // TODO: Appel API réel
    setTimeout(() => {
      this.isActionLoading = false;
      this.closeModals();
      alert('Planning approuvé avec succès !');
      this.retourInbox();
    }, 1000);
  }

  /**
   * Confirme le rejet
   */
  onRejetConfirm(data: any): void {
    if (!this.userContext) {
      alert('Erreur : contexte utilisateur non disponible');
      return;
    }

    this.isActionLoading = true;

    const payload = {
      planningId: this.planning.id,
      validateurId: this.userContext.id,
      validateurNom: this.userContext.nomComplet,
      validateurRole: this.userContext.roleNormalized,
      etape: this.etapeActuelle,
      action: 'REJETE',
      motif: data.motif,
      commentaire: data.commentaire,
      date: new Date().toISOString()
    };

    console.log('Rejet avec contexte:', payload);

    // TODO: Appel API réel
    setTimeout(() => {
      this.isActionLoading = false;
      this.closeModals();
      alert('Planning rejeté');
      this.retourInbox();
    }, 1000);
  }

  /**
   * Confirme la demande de modification
   */
  onDemandeConfirm(data: any): void {
    if (!this.userContext) {
      alert('Erreur : contexte utilisateur non disponible');
      return;
    }

    this.isActionLoading = true;

    const payload = {
      planningId: this.planning.id,
      validateurId: this.userContext.id,
      validateurNom: this.userContext.nomComplet,
      validateurRole: this.userContext.roleNormalized,
      etape: this.etapeActuelle,
      action: 'DEMANDE_MODIFICATION',
      modifications: data.modifications,
      commentaire: data.commentaire,
      date: new Date().toISOString()
    };

    console.log('Demande modification avec contexte:', payload);

    // TODO: Appel API réel
    setTimeout(() => {
      this.isActionLoading = false;
      this.closeModals();
      alert('Demande de modification envoyée');
      this.retourInbox();
    }, 1000);
  }

  /**
   * Soumet un commentaire
   */
  onSubmitComment(commentaire: string): void {
    if (!this.canComment) {
      alert('Vous n\'avez pas la permission de commenter');
      return;
    }

    if (!this.userContext) {
      alert('Erreur : contexte utilisateur non disponible');
      return;
    }

    this.isCommentSubmitting = true;

    const payload = {
      planningId: this.planning.id,
      auteurId: this.userContext.id,
      auteurNom: this.userContext.nomComplet,
      auteurRole: this.userContext.role,
      contenu: commentaire,
      date: new Date().toISOString()
    };

    console.log('Nouveau commentaire avec contexte:', payload);

    // TODO: Appel API réel
    setTimeout(() => {
      this.comments.push({
        id: this.comments.length + 1,
        author: this.userContext!.nomComplet,
        authorRole: this.userContext!.role,
        content: commentaire,
        createdAt: new Date().toISOString()
      });
      this.isCommentSubmitting = false;
    }, 500);
  }

  /**
   * Upload des fichiers
   */
  onUploadFiles(files: FileList): void {
    if (!this.canAttachFiles) {
      alert('Vous n\'avez pas la permission de joindre des fichiers');
      return;
    }

    if (!this.userContext) {
      alert('Erreur : contexte utilisateur non disponible');
      return;
    }

    this.isAttachmentUploading = true;

    // TODO: Upload réel vers l'API
    console.log('Upload par:', this.userContext.nomComplet);
    
    setTimeout(() => {
      this.isAttachmentUploading = false;
      alert('Fichiers uploadés avec succès');
      this.loadAttachments();
    }, 1000);
  }

  /**
   * Supprime une pièce jointe
   */
  onRemoveAttachment(attachmentId: number): void {
    if (!this.canAttachFiles) {
      alert('Vous n\'avez pas la permission de supprimer des fichiers');
      return;
    }

    // TODO: Appel API pour supprimer
    this.attachments = this.attachments.filter(a => a.id !== attachmentId);
  }

  /**
   * Réessaye de charger les commentaires
   */
  onRetryComments(): void {
    this.loadComments();
  }

  /**
   * Réessaye de charger les pièces jointes
   */
  onRetryAttachments(): void {
    this.loadAttachments();
  }

  /**
   * Ferme toutes les modales
   */
  closeModals(): void {
    this.showApprobationModal = false;
    this.showRejetModal = false;
    this.showDemandeModal = false;
  }

  /**
   * Retour à la boîte de réception
   */
  retourInbox(): void {
    this.router.navigate(['/workflow/inbox']);
  }

  /**
   * Réessaye de charger les données
   */
  retryLoad(): void {
    this.loadData();
  }

  /**
   * Ouvre le planning complet
   */
  ouvrirPlanningComplet(): void {
    // TODO: Navigation vers le planning complet
    console.log('Ouverture planning complet');
  }

  /**
   * Exporte le planning en PDF
   */
  exporterPdf(): void {
    // TODO: Génération du PDF
    console.log('Export PDF');
  }

  // Méthodes utilitaires

  private getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      'EN_ATTENTE': 'En attente de validation',
      'VALIDE': 'Validé',
      'REJETE': 'Rejeté',
      'EN_MODIFICATION': 'En modification'
    };
    return labels[status] || status;
  }

  private formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
}
```

## Modifications dans le template (.html)

Ajouter l'affichage du contexte utilisateur dans l'en-tête :

```html
<!-- Ajout dans la section des informations générales -->
<section class="panel">
    <h3>INFORMATIONS GÉNÉRALES</h3>
    <div class="panel-content info-grid">
        <p>Créé par : <strong>{{ createdByLabel }}</strong> le {{ createdAtLabel }}</p>
        <p>Service : <strong>{{ planning.serviceName }}</strong></p>
        <p>Version : <strong>v{{ planning.lockVersion || 1 }}</strong></p>
        <p>Statut : <strong>{{ statusLabel }}</strong></p>
        <p>Dernière action : <strong>{{ derniereActionLabel }}</strong></p>
        
        <!-- NOUVEAU : Affichage du contexte utilisateur -->
        <div class="user-context-info" *ngIf="userContext">
            <hr>
            <p>Vous êtes connecté en tant que : <strong>{{ userContext.nomComplet }}</strong></p>
            <p>Rôle : <strong>{{ userContext.role }}</strong></p>
            <p *ngIf="userContext.serviceNom">Votre service : <strong>{{ userContext.serviceNom }}</strong></p>
            <p *ngIf="userContext.poleNom">Votre pôle : <strong>{{ userContext.poleNom }}</strong></p>
        </div>
    </div>
</section>
```

Ajouter un message si l'utilisateur n'a pas les permissions :

```html
<!-- À ajouter dans la zone d'action -->
<section class="panel">
    <h3>ZONE D'ACTION</h3>
    <div class="panel-content action-zone">
        
        <!-- Message d'information si pas de permission -->
        <div class="alert alert-info" *ngIf="!canAct && userContext">
            <p>
                <strong>ℹ️ Information :</strong> 
                Vous n'avez pas les permissions nécessaires pour valider ce planning.
            </p>
            <p *ngIf="!canValidate">
                Raison : Votre rôle ({{ userContext.role }}) ne permet pas de valider.
            </p>
            <p *ngIf="canValidate && !canAct">
                Raison : Ce planning n'est pas dans votre périmètre de validation 
                (Service {{ planning.serviceName }}, Pôle {{ planning.poleId }}).
            </p>
        </div>

        <!-- Formulaire existant -->
        <label for="workflow-comment">Commentaire</label>
        <textarea
            id="workflow-comment"
            rows="3"
            [(ngModel)]="actionComment"
            [disabled]="isActionLoading || !canAct"
            placeholder="Ajouter un commentaire complémentaire..."
        ></textarea>

        <div class="action-buttons">
            <button 
                type="button" 
                class="btn btn-reject" 
                [disabled]="!canAct || isActionLoading" 
                (click)="ouvrirModalRejet()">
                ✗ Rejeter
            </button>
            <button 
                type="button" 
                class="btn btn-modif" 
                [disabled]="!canAct || isActionLoading" 
                (click)="ouvrirModalDemandeModification()">
                ✏️ Demander modif
            </button>
            <button 
                type="button" 
                class="btn btn-approve" 
                [disabled]="!canAct || isActionLoading" 
                (click)="ouvrirModalApprobation()">
                ✓ Approuver
            </button>
        </div>
    </div>
</section>
```

## Styles CSS optionnels (.scss)

```scss
.user-context-info {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid #e0e0e0;
  font-size: 0.9rem;
  color: #666;

  p {
    margin: 0.25rem 0;
  }

  strong {
    color: #333;
  }
}

.alert {
  padding: 1rem;
  border-radius: 4px;
  margin-bottom: 1rem;

  &.alert-info {
    background-color: #e3f2fd;
    border: 1px solid #2196f3;
    color: #1565c0;
  }

  p {
    margin: 0.5rem 0;

    &:first-child {
      margin-top: 0;
    }

    &:last-child {
      margin-bottom: 0;
    }
  }
}
```

## Points clés de l'intégration

1. **Injection du service** : `AuthService` injecté dans le constructeur
2. **Abonnement au contexte** : Utilisation de `userContext$` avec `takeUntil` pour éviter les fuites mémoire
3. **Calcul des permissions** : Méthode `updatePermissions()` appelée automatiquement
4. **Vérification du périmètre** : Utilisation de `canAccessPlanning()` pour vérifier l'accès au planning spécifique
5. **Contexte dans les payloads API** : Inclusion du contexte utilisateur dans toutes les requêtes
6. **Affichage conditionnel** : Messages adaptés selon les permissions de l'utilisateur
7. **Gestion des erreurs** : Vérification que le contexte existe avant d'agir

## Avantages de cette approche

✅ **Centralisation** : Toute la logique d'authentification est dans le service
✅ **Réactivité** : Le composant réagit automatiquement aux changements de contexte
✅ **Type-safety** : TypeScript garantit la cohérence des types
✅ **Traçabilité** : Chaque action inclut le contexte utilisateur complet
✅ **UX améliorée** : Messages clairs expliquant pourquoi l'utilisateur ne peut pas agir
