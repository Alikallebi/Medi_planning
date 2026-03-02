import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Assignment, Conflict, DragPlanningItem, DropTargetCell, Personnel } from 'src/app/demo/api/planning.models';

@Component({
    selector: 'app-weekly-planning',
    templateUrl: './weekly-planning.component.html',
    styleUrls: ['./weekly-planning.component.css']
})
export class WeeklyPlanningComponent {
    @Input() personnel: Personnel[] = [];
    @Input() assignments: Assignment[] = [];
    @Input() weekDays: string[] = [];
    @Input() dayDates: Date[] = [];
    @Input() conflicts: Conflict[] = [];
    @Input() dropValidator: ((drag: DragPlanningItem, target: DropTargetCell) => boolean) | null = null;
    @Input() selectedCellKeys = new Set<string>();

    @Output() cellDropped = new EventEmitter<{ dragData: DragPlanningItem; targetData: DropTargetCell }>();
    @Output() cellClicked = new EventEmitter<{ personnelId: string; day: number }>();
    @Output() cellContextMenu = new EventEmitter<{ personnelId: string; day: number; event: MouseEvent }>();
    @Output() selectionStart = new EventEmitter<{ personnelId: string; day: number }>();
    @Output() selectionEnter = new EventEmitter<{ personnelId: string; day: number }>();
    @Output() selectionEnd = new EventEmitter<void>();

    get dayIndexes(): number[] {
        return this.weekDays.map((_, index) => index);
    }

    getAssignment(personnelId: string, day: number): Assignment | null {
        return this.assignments.find(item => item.personnelId === personnelId && item.day === day) || null;
    }

    hasConflict(personnelId: string, day: number): boolean {
        return this.conflicts.some(conflict => conflict.personnelId === personnelId && conflict.day === day);
    }

    getConflict(personnelId: string, day: number): Conflict | null {
        return this.conflicts.find(conflict => conflict.personnelId === personnelId && conflict.day === day) || null;
    }

    getCellKey(personnelId: string, day: number): string {
        return `${personnelId}-${day}`;
    }
}
