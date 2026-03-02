export interface WorkflowConfigEtapeDTO {
    ordre: number;
    roleValidateur: string;
    validateurSpecifiqueId?: number;
    delaiMaxHeures?: number;
}

export interface CreateWorkflowConfigDTO {
    serviceId: number;
    etapes: WorkflowConfigEtapeDTO[];
}

export interface UpdateWorkflowConfigDTO extends Partial<CreateWorkflowConfigDTO> {
    id: number;
}