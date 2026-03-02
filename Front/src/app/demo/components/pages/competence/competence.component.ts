import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Competence, CompetenceService } from '../../../service/competence.service';

@Component({
  selector: 'app-competence',
  templateUrl: './competence.component.html',
  styleUrls: ['./competence.component.css'],
  providers: [MessageService, ConfirmationService]
})
export class CompetenceComponent implements OnInit {
  competences: Competence[] = [];
  competenceDialog = false;
  submitted = false;
  loading = false;
  competenceForm: FormGroup;
  editingId: number | null = null;

  constructor(
    private competenceService: CompetenceService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService,
    private formBuilder: FormBuilder
  ) {
    this.competenceForm = this.formBuilder.group({
      nom: ['', Validators.required],
      description: [''],
      actif: [true]
    });
  }

  ngOnInit(): void {
    this.loadCompetences();
  }

  get nomControl() {
    return this.competenceForm.get('nom');
  }

  loadCompetences(): void {
    this.loading = true;
    this.competenceService.getCompetences().subscribe(
      (data: Competence[]) => {
        this.competences = data;
        this.loading = false;
      },
      () => {
        this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de charger les competences' });
        this.loading = false;
      }
    );
  }

  openNew(): void {
    this.editingId = null;
    this.submitted = false;
    this.competenceForm.reset({ nom: '', description: '', actif: true });
    this.competenceDialog = true;
  }

  editCompetence(competence: Competence): void {
    this.editingId = competence.id;
    this.submitted = false;
    this.competenceForm.reset({
      nom: competence.nom,
      description: competence.description || '',
      actif: competence.actif
    });
    this.competenceDialog = true;
  }

  deleteCompetence(competence: Competence): void {
    this.confirmationService.confirm({
      message: 'Etes-vous sur de vouloir supprimer cette competence?',
      header: 'Confirmation',
      icon: 'pi pi-exclamation-triangle',
      accept: () => {
        this.competenceService.deleteCompetence(competence.id).subscribe(
          () => {
            this.competences = this.competences.filter(c => c.id !== competence.id);
            this.messageService.add({ severity: 'success', summary: 'Succes', detail: 'Competence supprimee' });
          },
          () => {
            this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Erreur lors de la suppression' });
          }
        );
      }
    });
  }

  saveCompetence(): void {
    this.submitted = true;

    const nomValue = (this.competenceForm.value.nom || '').trim();
    if (!nomValue) {
      this.nomControl?.setErrors({ required: true });
      return;
    }

    this.competenceForm.patchValue({ nom: nomValue });

    const payload = {
      nom: nomValue,
      description: this.competenceForm.value.description || '',
      actif: !!this.competenceForm.value.actif
    };

    if (this.competenceForm.invalid) {
      return;
    }

    if (this.editingId) {
      this.competenceService.updateCompetence(this.editingId, payload).subscribe(
        (updated: Competence) => {
          this.competences = this.competences.map(c => (c.id === updated.id ? updated : c));
          this.messageService.add({ severity: 'success', summary: 'Succes', detail: 'Competence modifiee' });
          this.competenceDialog = false;
        },
        () => {
          this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Erreur lors de la modification' });
        }
      );
    } else {
      this.competenceService.createCompetence(payload).subscribe(
        (created: Competence) => {
          this.competences = [...this.competences, created];
          this.messageService.add({ severity: 'success', summary: 'Succes', detail: 'Competence creee' });
          this.competenceDialog = false;
        },
        () => {
          this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Erreur lors de la creation' });
        }
      );
    }
  }

  hideDialog(): void {
    this.competenceDialog = false;
    this.submitted = false;
  }
}
