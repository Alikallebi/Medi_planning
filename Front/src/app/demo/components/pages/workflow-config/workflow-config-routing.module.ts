import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { WorkflowConfigComponent } from './workflow-config.component';

@NgModule({
  imports: [
    RouterModule.forChild([
      { path: '', component: WorkflowConfigComponent }
    ])
  ],
  exports: [RouterModule]
})
export class WorkflowConfigRoutingModule { }
