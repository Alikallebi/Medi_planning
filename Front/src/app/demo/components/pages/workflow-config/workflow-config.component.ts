import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { WorkflowConfig, WorkflowConfigService, WorkflowRole } from '../../../service/workflow-config.service';

@Component({
  selector: 'app-workflow-config',
  templateUrl: './workflow-config.component.html',
  styleUrls: ['./workflow-config.component.css'],
  providers: [MessageService, ConfirmationService]
})
export class WorkflowConfigComponent implements OnInit {
  workflows: WorkflowConfig[] = [];
  workflowDialog = false;
  submitted = false;
  loading = false;
  workflowForm: FormGroup;
  editingId: number | null = null;

  roleOptions = [
    { label: 'CHEF_EQUIPE', value: 'CHEF_EQUIPE' as WorkflowRole },
    { label: 'RESPONSABLE', value: 'RESPONSABLE' as WorkflowRole },
    { label: 'ADMIN', value: 'ADMIN' as WorkflowRole }
  ];

  constructor(
    private workflowService: WorkflowConfigService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService,
    private formBuilder: FormBuilder
  ) {
    this.workflowForm = this.formBuilder.group({
      nomWorkflow: ['', Validators.required],
      niveauValidation: [1, [Validators.required, Validators.min(1)]],
      roleValidator: ['CHEF_EQUIPE', Validators.required],
      delaiHeures: [0, [Validators.required, Validators.min(0)]],
      actif: [true]
    });
  }

  ngOnInit(): void {
    this.loadWorkflows();
  }

  get nomWorkflowControl() {
    return this.workflowForm.get('nomWorkflow');
  }

  get niveauValidationControl() {
    return this.workflowForm.get('niveauValidation');
  }

  get roleValidatorControl() {
    return this.workflowForm.get('roleValidator');
  }

  get delaiHeuresControl() {
    return this.workflowForm.get('delaiHeures');
  }

  loadWorkflows(): void {
    this.loading = true;
    this.workflowService.getWorkflows().subscribe(
      (data: WorkflowConfig[]) => {
        this.workflows = data;
        this.loading = false;
      },
      () => {
        this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de charger les workflows' });
        this.loading = false;
      }
    );
  }

  openNew(): void {
    this.editingId = null;
    this.submitted = false;
    this.workflowForm.reset({
      nomWorkflow: '',
      niveauValidation: 1,
      roleValidator: 'CHEF_EQUIPE',
      delaiHeures: 0,
      actif: true
    });
    this.workflowDialog = true;
  }

  editWorkflow(workflow: WorkflowConfig): void {
    this.editingId = workflow.id;
    this.submitted = false;
    this.workflowForm.reset({
      nomWorkflow: workflow.nomWorkflow,
      niveauValidation: workflow.niveauValidation,
      roleValidator: workflow.roleValidator,
      delaiHeures: workflow.delaiHeures,
      actif: workflow.actif
    });
    this.workflowDialog = true;
  }

  deleteWorkflow(workflow: WorkflowConfig): void {
    this.confirmationService.confirm({
      message: 'Etes-vous sur de vouloir supprimer ce workflow?',
      header: 'Confirmation',
      icon: 'pi pi-exclamation-triangle',
      accept: () => {
        this.workflowService.deleteWorkflow(workflow.id).subscribe(
          () => {
            this.workflows = this.workflows.filter(w => w.id !== workflow.id);
            this.messageService.add({ severity: 'success', summary: 'Succes', detail: 'Workflow supprime' });
          },
          () => {
            this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Erreur lors de la suppression' });
          }
        );
      }
    });
  }

  saveWorkflow(): void {
    this.submitted = true;

    const nomValue = (this.workflowForm.value.nomWorkflow || '').trim();
    if (!nomValue) {
      this.nomWorkflowControl?.setErrors({ required: true });
      return;
    }

    this.workflowForm.patchValue({ nomWorkflow: nomValue });

    if (this.workflowForm.invalid) {
      return;
    }

    const payload = {
      nomWorkflow: nomValue,
      niveauValidation: Number(this.workflowForm.value.niveauValidation),
      roleValidator: this.workflowForm.value.roleValidator,
      delaiHeures: Number(this.workflowForm.value.delaiHeures),
      actif: !!this.workflowForm.value.actif
    };

    if (this.editingId) {
      this.workflowService.updateWorkflow(this.editingId, payload).subscribe(
        (updated: WorkflowConfig) => {
          this.workflows = this.workflows.map(w => (w.id === updated.id ? updated : w));
          this.messageService.add({ severity: 'success', summary: 'Succes', detail: 'Workflow modifie' });
          this.workflowDialog = false;
        },
        () => {
          this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Erreur lors de la modification' });
        }
      );
    } else {
      this.workflowService.createWorkflow(payload).subscribe(
        (created: WorkflowConfig) => {
          this.workflows = [...this.workflows, created];
          this.messageService.add({ severity: 'success', summary: 'Succes', detail: 'Workflow cree' });
          this.workflowDialog = false;
        },
        () => {
          this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Erreur lors de la creation' });
        }
      );
    }
  }

  hideDialog(): void {
    this.workflowDialog = false;
    this.submitted = false;
  }
}
