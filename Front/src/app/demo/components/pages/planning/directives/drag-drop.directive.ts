import { Directive, ElementRef, HostBinding, HostListener, Input } from '@angular/core';
import { DragPlanningItem } from 'src/app/demo/api/planning.models';
import { DragDropService } from 'src/app/demo/service/drag-drop.service';

@Directive({
    selector: '[appDragDrop]'
})
export class DragDropDirective {
    @Input() dragData!: DragPlanningItem;
    @Input() dragDisabled = false;

    @HostBinding('attr.draggable')
    get draggableAttr(): boolean {
        return !this.dragDisabled;
    }

    constructor(
        private readonly dragDropService: DragDropService,
        private readonly elementRef: ElementRef<HTMLElement>
    ) {}

    @HostListener('dragstart', ['$event'])
    onDragStart(event: DragEvent): void {
        if (this.dragDisabled || !this.dragData) {
            event.preventDefault();
            return;
        }

        event.dataTransfer?.setData('text/plain', JSON.stringify(this.dragData));
        event.dataTransfer!.effectAllowed = 'move';
        this.dragDropService.startDrag(this.dragData);
        this.elementRef.nativeElement.classList.add('is-dragging');
    }

    @HostListener('dragend')
    onDragEnd(): void {
        this.dragDropService.clearDrag();
        this.elementRef.nativeElement.classList.remove('is-dragging');
    }
}
