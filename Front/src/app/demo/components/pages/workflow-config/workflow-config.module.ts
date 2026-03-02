import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { WorkflowConfigRoutingModule } from './workflow-config-routing.module';
import { WorkflowConfigComponent } from './workflow-config.component';

import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { RippleModule } from 'primeng/ripple';
import { ToastModule } from 'primeng/toast';
import { InputTextModule } from 'primeng/inputtext';
import { DialogModule } from 'primeng/dialog';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TooltipModule } from 'primeng/tooltip';
import { InputSwitchModule } from 'primeng/inputswitch';
import { DropdownModule } from 'primeng/dropdown';
import { TagModule } from 'primeng/tag';
import { InputNumberModule } from 'primeng/inputnumber';

@NgModule({
  imports: [
    CommonModule,
    ReactiveFormsModule,
    WorkflowConfigRoutingModule,
    TableModule,
    ButtonModule,
    RippleModule,
    ToastModule,
    InputTextModule,
    DialogModule,
    ConfirmDialogModule,
    TooltipModule,
    InputSwitchModule,
    DropdownModule,
    TagModule,
    InputNumberModule
  ],
  declarations: [WorkflowConfigComponent]
})
export class WorkflowConfigModule { }
