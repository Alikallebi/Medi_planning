import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Assignment, Conflict, DragPlanningItem, DropTargetCell, Personnel } from 'src/app/demo/api/planning.models';

@Component({
    selector: 'app-planning-cell',
    templateUrl: './planning-cell.component.html',
    styleUrls: ['./planning-cell.component.css']
})
export class PlanningCellComponent {
    @Input() personnel!: Personnel;
    @Input() dayIndex!: number;
    @Input() dayDate!: Date;
    @Input() assignment: Assignment | null = null;
    @Input() hasConflict = false;
    @Input() conflict: Conflict | null = null;
    @Input() selected = false;
    @Input() dropValidator: ((drag: DragPlanningItem, target: DropTargetCell) => boolean) | null = null;

    @Output() dropped = new EventEmitter<{ dragData: DragPlanningItem; targetData: DropTargetCell }>();
    @Output() clicked = new EventEmitter<{ personnelId: string; day: number }>();
    @Output() contextMenuAction = new EventEmitter<{ personnelId: string; day: number; event: MouseEvent }>();
    @Output() selectionStart = new EventEmitter<{ personnelId: string; day: number }>();
    @Output() selectionEnter = new EventEmitter<{ personnelId: string; day: number }>();
    @Output() selectionEnd = new EventEmitter<void>();

    get dropData(): DropTargetCell {
        return {
            personnelId: this.personnel.id,
            day: this.dayIndex
        };
    }

    toDragItem(): DragPlanningItem {
        return {
            source: 'planning',
            personnelId: this.assignment!.personnelId,
            shiftType: this.assignment!.shiftType,
            assignmentId: this.assignment!.id,
            posteId: this.assignment!.posteId,
            posteLabel: this.assignment!.posteLabel,
            startTime: this.assignment!.startTime,
            endTime: this.assignment!.endTime
        };
    }

    get shiftLabel(): string {
        if (!this.assignment) {
            return '';
        }

        const map: Record<string, string> = {
            jour: 'Jour',
            nuit: 'Nuit',
            garde: 'Garde',
            astreinte: 'Astreinte',
            repos: 'Congé / Repos',
            conges: 'Congés',
            formation: 'Formation'
        };

        return map[this.assignment.shiftType] || this.assignment.shiftType;
    }

    get compactLine(): string {
        if (!this.assignment) {
            return '';
        }

        const explicitLabel = (this.assignment.posteLabel || '').trim();
        if (explicitLabel.length > 0 && !this.assignment.startTime && !this.assignment.endTime) {
            return explicitLabel;
        }

        const timeRange = this.assignment.startTime && this.assignment.endTime
            ? `${this.assignment.startTime}-${this.assignment.endTime}`
            : '';

        if (timeRange) {
            return `${this.shiftLabel} ${timeRange}`;
        }

        return this.shiftLabel;
    }

    get isVacation(): boolean {
        return this.assignment?.shiftType === 'conges' || this.personnel?.status === 'conges';
    }

    get isRestDay(): boolean {
        if (this.assignment) {
            return false;
        }

        if (this.dayDate instanceof Date && !Number.isNaN(this.dayDate.getTime())) {
            const day = this.dayDate.getDay();
            return day === 0 || day === 6;
        }

        return false;
    }

    get cellTitle(): string {
        if (this.conflict?.description) {
            return this.conflict.details ? `${this.conflict.description} (${this.conflict.details})` : this.conflict.description;
        }
        if (this.assignment?.posteLabel) {
            return this.assignment.posteLabel;
        }
        if (this.isVacation) {
            return 'Jour de congé';
        }
        if (this.isRestDay) {
            return 'Jour de repos';
        }
        return 'Cellule vide';
    }

    onClickCell(): void {
        this.clicked.emit(this.dropData);
    }

    onContextMenu(event: MouseEvent): void {
        event.preventDefault();
        this.contextMenuAction.emit({ ...this.dropData, event });
    }

    onSelectionStart(): void {
        this.selectionStart.emit(this.dropData);
    }

    onSelectionEnter(): void {
        this.selectionEnter.emit(this.dropData);
    }

    onSelectionEnd(): void {
        this.selectionEnd.emit();
    }

    get shiftIcon(): string {
        if (!this.assignment) return 'pi-calendar';
        const map: Record<string, string> = {
            jour:       'pi-sun',
            nuit:       'pi-moon',
            garde:      'pi-shield',
            astreinte:  'pi-bell',
            repos:      'pi-home',
            conges:     'pi-umbrella',
            formation:  'pi-book'
        };
        return map[this.assignment.shiftType] || 'pi-circle-fill';
    }
}
