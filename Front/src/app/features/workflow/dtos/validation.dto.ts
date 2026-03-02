export interface ApprobationDTO {
    planningId: number;
    commentaire?: string;
}

export interface RejetDTO {
    planningId: number;
    motif: string;
    commentaire: string;
    dateLimite?: Date;
}

export interface DemandeModificationDTO {
    planningId: number;
    commentaire: string;
}