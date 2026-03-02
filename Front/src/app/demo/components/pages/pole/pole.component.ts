import { Component, OnInit } from '@angular/core';
import { MessageService, ConfirmationService } from 'primeng/api';
import { ServiceManagementService } from '../../../service/service-management.service';
import { StaffService } from '../../../service/staff.service';
import {
  Equipe,
  TypeEquipe,
  StatutActif,
  TypeHoraires,
  HoraireJour
} from '../../../service/equipe.service';
import { EquipeService } from '../../../service/equipe.service';

@Component({
  selector: 'app-pole',
  templateUrl: './pole.component.html',
  styleUrls: ['./pole.component.scss'],
  providers: [MessageService, ConfirmationService]
})
export class PoleComponent implements OnInit {

  equipes: Equipe[] = [];
  selectedEquipes: Equipe[] = [];
  equipeDialog: boolean = false;
  submitted: boolean = false;
  equipe: Equipe = {};
  cols: any[] = [];
  loading: boolean = false;
  services: any[] = [];
  responsables: any[] = [];

  typesEquipe: any[] = [];
  typesHoraires: any[] = [];
  statuts: any[] = [];
  postesDisponibles: any[] = [];

  joursHoraires: HoraireJour[] = [];

  identiteSectionCollapsed: boolean = false;
  responsablesSectionCollapsed: boolean = false;
  compositionSectionCollapsed: boolean = false;
  horairesSectionCollapsed: boolean = false;
  postesSectionCollapsed: boolean = false;
  parametresSectionCollapsed: boolean = false;

  horairesPersonnalises: HoraireJour[] = [];

  constructor(
    private serviceService: ServiceManagementService,
    private equipeService: EquipeService,
    private staffService: StaffService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService
  ) { }

  ngOnInit(): void {
    this.loadEquipes();
    this.loadServices();
    this.loadResponsables();
    this.initializeOptions();
    this.initializeHoraires();
    this.cols = [
      { field: 'nom', header: 'Nom' },
      { field: 'code', header: 'Code' },
      { field: 'service', header: 'Service' },
      { field: 'typeEquipe', header: 'Type' },
      { field: 'statut', header: 'Statut' },
      { field: 'actions', header: 'Actions' }
    ];
  }

  initializeOptions(): void {
    this.typesEquipe = [
      { label: TypeEquipe.JOUR, value: TypeEquipe.JOUR },
      { label: TypeEquipe.NUIT, value: TypeEquipe.NUIT },
      { label: TypeEquipe.MIXTE, value: TypeEquipe.MIXTE },
      { label: TypeEquipe.GARDE, value: TypeEquipe.GARDE },
      { label: TypeEquipe.ROTATION, value: TypeEquipe.ROTATION },
      { label: TypeEquipe.SPECIFIQUE, value: TypeEquipe.SPECIFIQUE }
    ];

    this.typesHoraires = [
      { label: TypeHoraires.STANDARDS, value: TypeHoraires.STANDARDS },
      { label: TypeHoraires.PERSONNALISES, value: TypeHoraires.PERSONNALISES }
    ];

    this.statuts = [
      { label: StatutActif.ACTIF, value: StatutActif.ACTIF },
      { label: StatutActif.INACTIF, value: StatutActif.INACTIF }
    ];

    this.postesDisponibles = [
      { label: 'Matin (07h-14h)', value: 'Matin (07h-14h)' },
      { label: 'Après-midi (14h-21h)', value: 'Après-midi (14h-21h)' },
      { label: 'Nuit (21h-07h)', value: 'Nuit (21h-07h)' },
      { label: 'Garde weekend', value: 'Garde weekend' },
      { label: 'Astreinte', value: 'Astreinte' },
      { label: 'Consultation', value: 'Consultation' }
    ];
  }

  initializeHoraires(): void {
    const jours = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
    this.joursHoraires = jours.map(jour => ({
      jour,
      debut: jour === 'Samedi' ? '08:00' : (jour === 'Dimanche' ? '' : '07:00'),
      fin: jour === 'Samedi' ? '12:00' : (jour === 'Dimanche' ? '' : '19:00'),
      pause: jour !== 'Dimanche' && jour !== 'Samedi'
    }));
  }

  loadEquipes(): void {
    this.loading = true;
    this.equipeService.getEquipes().subscribe(
      (data: Equipe[]) => {
        this.equipes = data;
        this.loading = false;
      },
      () => {
        this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de charger les équipes' });
        this.loading = false;
      }
    );
  }

  loadServices(): void {
    this.serviceService.getServices().subscribe(
      (data: any[]) => {
        this.services = data.map(s => ({ label: s.nom, value: s }));
      },
      () => {
        this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de charger les services' });
      }
    );
  }

  loadResponsables(): void {
    const serviceId = this.equipe?.service?.id;

    if (!serviceId) {
      this.responsables = [];
      return;
    }

    this.staffService.getAll(serviceId).subscribe(
      (users: any[]) => {
        this.responsables = (users ?? []).map((user) => {
          const fullName = `${user?.prenom ?? ''} ${user?.nom ?? ''}`.trim();
          const role = (user?.role ?? '').toString().trim();
          return {
            label: role ? `${fullName} (${role})` : fullName,
            value: { id: user?.id, nom: fullName }
          };
        });

        if (this.equipe?.chefEquipe?.id) {
          const selectedStillExists = this.responsables.some(r => r?.value?.id === this.equipe.chefEquipe.id);
          if (!selectedStillExists) {
            this.equipe.chefEquipe = null;
          }
        }
      },
      () => {
        this.responsables = [];
        this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de charger les utilisateurs du service sélectionné' });
      }
    );
  }

  openNew(): void {
    this.equipe = {
      statut: StatutActif.ACTIF,
      couleur: '#f59e0b',
      capaciteMaximale: 10,
      compositionSouhaitee: { medecins: 3, infirmiers: 5, autres: 2 },
      typeHoraires: TypeHoraires.STANDARDS,
      postesAssures: [],
      competencesSpecifiques: [],
      equipeVolante: false,
      pauseDejeuner: { debut: '12:00', fin: '13:30' },
      dateCreation: new Date()
    };
    this.horairesPersonnalises = [...this.joursHoraires];
    this.submitted = false;
    this.loadResponsables();
    this.equipeDialog = true;
    this.resetSections();
  }

  resetSections(): void {
    this.identiteSectionCollapsed = false;
    this.responsablesSectionCollapsed = false;
    this.compositionSectionCollapsed = false;
    this.horairesSectionCollapsed = false;
    this.postesSectionCollapsed = false;
    this.parametresSectionCollapsed = false;
  }

  editEquipe(equipe: Equipe): void {
    this.equipe = { ...equipe };
    this.horairesPersonnalises = this.equipe.horairesPersonnalises ? [...this.equipe.horairesPersonnalises] : [...this.joursHoraires];
    this.loadResponsables();
    this.equipeDialog = true;
    this.resetSections();
  }

  onServiceSelectionChange(): void {
    this.equipe.chefEquipe = null;
    this.loadResponsables();
  }

  deleteEquipe(equipe: Equipe): void {
    this.confirmationService.confirm({
      message: 'Êtes-vous sûr de vouloir supprimer cette équipe?',
      header: 'Confirmation',
      icon: 'pi pi-exclamation-triangle',
      accept: () => {
        this.equipeService.deleteEquipe(equipe.id!).subscribe(
          () => {
            this.equipes = this.equipes.filter(e => e.id !== equipe.id);
            this.messageService.add({ severity: 'success', summary: 'Succès', detail: 'Équipe supprimée' });
          },
          () => {
            this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Erreur lors de la suppression' });
          }
        );
      }
    });
  }

  saveEquipe(): void {
    this.submitted = true;

    if (!this.equipe.nom || !this.equipe.code || !this.equipe.service || !this.equipe.chefEquipe) {
      this.messageService.add({ severity: 'warn', summary: 'Attention', detail: 'Veuillez remplir tous les champs obligatoires' });
      return;
    }

    if (this.equipe.typeHoraires === TypeHoraires.PERSONNALISES) {
      this.equipe.horairesPersonnalises = this.horairesPersonnalises;
    }

    if (this.equipe.id) {
      this.equipeService.updateEquipe(this.equipe.id, this.equipe).subscribe(
        () => {
          const index = this.equipes.findIndex(e => e.id === this.equipe.id);
          if (index !== -1) {
            this.equipes[index] = this.equipe;
          }
          this.messageService.add({ severity: 'success', summary: 'Succès', detail: 'Équipe modifiée' });
          this.equipeDialog = false;
          this.equipe = {};
          this.loadEquipes();
        },
        () => {
          this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Erreur lors de la modification' });
        }
      );
    } else {
      this.equipeService.createEquipe(this.equipe).subscribe(
        (newEquipe: Equipe) => {
          this.equipes.push(newEquipe);
          this.messageService.add({ severity: 'success', summary: 'Succès', detail: 'Équipe créée' });
          this.equipeDialog = false;
          this.equipe = {};
          this.loadEquipes();
        },
        () => {
          this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Erreur lors de la création' });
        }
      );
    }
  }

  saveAndAddMembers(): void {
    if (!this.equipe.nom || !this.equipe.code || !this.equipe.service || !this.equipe.chefEquipe) {
      this.messageService.add({ severity: 'warn', summary: 'Attention', detail: 'Veuillez remplir tous les champs obligatoires' });
      return;
    }
    this.saveEquipe();
  }

  hideDialog(): void {
    this.equipeDialog = false;
    this.submitted = false;
  }

  getSeverity(statut: string | undefined): string {
    switch (statut) {
      case StatutActif.ACTIF:
        return 'success';
      case StatutActif.INACTIF:
        return 'danger';
      default:
        return 'info';
    }
  }
}
