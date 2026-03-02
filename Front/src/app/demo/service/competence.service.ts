import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';

export interface Competence {
  id: number;
  nom: string;
  description?: string;
  actif: boolean;
}

@Injectable({ providedIn: 'root' })
export class CompetenceService {
  private competences: Competence[] = [
    { id: 1, nom: 'Communication', description: 'Echanges clairs et efficaces', actif: true },
    { id: 2, nom: 'Gestion du temps', description: 'Priorisation et respect des delais', actif: true },
    { id: 3, nom: 'Analyse', description: 'Resolution de problemes complexes', actif: true },
    { id: 4, nom: 'Leadership', description: 'Animation et motivation d\'equipe', actif: false }
  ];

  getCompetences(): Observable<Competence[]> {
    return of([...this.competences]);
  }

  createCompetence(payload: Omit<Competence, 'id'>): Observable<Competence> {
    const newId = Math.max(0, ...this.competences.map(c => c.id)) + 1;
    const newCompetence: Competence = { id: newId, ...payload };
    this.competences = [...this.competences, newCompetence];
    return of(newCompetence);
  }

  updateCompetence(id: number, payload: Omit<Competence, 'id'>): Observable<Competence> {
    const index = this.competences.findIndex(c => c.id === id);
    const updated: Competence = { id, ...payload };
    if (index !== -1) {
      this.competences = this.competences.map(c => (c.id === id ? updated : c));
    }
    return of(updated);
  }

  deleteCompetence(id: number): Observable<void> {
    this.competences = this.competences.filter(c => c.id !== id);
    return of(void 0);
  }
}
