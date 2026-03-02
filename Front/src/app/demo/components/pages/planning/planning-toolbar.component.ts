import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
    selector: 'app-planning-toolbar',
    templateUrl: './planning-toolbar.component.html',
    styleUrls: ['./planning-toolbar.component.css']
})
export class PlanningToolbarComponent {
    @Input() weekLabel = '';
    @Input() currentView: 'hebdomadaire' | 'journaliere' | 'mensuelle' = 'hebdomadaire';
    @Input() currentFilter: 'all' | 'medecin' | 'infirmier' | 'vacant' = 'all';
    @Input() loading = false;

    @Output() previousWeek = new EventEmitter<void>();
    @Output() nextWeek = new EventEmitter<void>();
    @Output() goToday = new EventEmitter<void>();
    @Output() viewChanged = new EventEmitter<'hebdomadaire' | 'journaliere' | 'mensuelle'>();
    @Output() filterChanged = new EventEmitter<'all' | 'medecin' | 'infirmier' | 'vacant'>();
    @Output() exportPlanning = new EventEmitter<'pdf' | 'excel' | 'csv'>();
    @Output() validatePlanning = new EventEmitter<void>();
}
