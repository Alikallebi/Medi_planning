import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, interval } from 'rxjs';
import { switchMap, catchError, tap, map } from 'rxjs/operators';
import { environment } from 'src/environments/environment';

export interface WorkflowNotification {
    id: string;
    userId: string;
    type: 'WORKFLOW_SUBMITTED' | 'WORKFLOW_APPROVED' | 'WORKFLOW_REJECTED' | 'WORKFLOW_REMINDER' | 'VERSION_CREATED' | 'WORKFLOW_MODIFICATION_REQUESTED';
    planningId: string;
    message: string;
    actionUrl?: string;
    isRead: boolean;
    createdAt: string;
    readAt?: string;
}

@Injectable({
    providedIn: 'root'
})
export class NotificationHubService {
    private readonly apiUrl = `${environment.apiBaseUrl}/api/workflow/notifications`;
    private readonly notificationsSubject = new BehaviorSubject<WorkflowNotification[]>([]);
    private readonly unreadCountSubject = new BehaviorSubject<number>(0);
    
    readonly notifications$ = this.notificationsSubject.asObservable();
    readonly unreadCount$ = this.unreadCountSubject.asObservable();

    constructor(private readonly http: HttpClient) {}

    /**
     * Démarre le polling des notifications pour un utilisateur
     */
    startPolling(userId: string, intervalMs: number = 30000): void {
        console.log(`🔔 [NotificationHub] Démarrage du polling pour userId=${userId}, intervalle=${intervalMs}ms`);
        // Charger immédiatement
        this.loadNotifications(userId);

        // Puis charger à intervalle régulier
        interval(intervalMs)
            .pipe(switchMap(() => this.loadNotifications(userId)))
            .subscribe();
    }

    /**
     * Charge les notifications d'un utilisateur
     */
    private loadNotifications(userId: string): Observable<WorkflowNotification[]> {
        const url = `${this.apiUrl}?userId=${userId}`;
        console.log(`🔔 [NotificationHub] GET ${url}`);
        return this.http
            .get<any>(url)
            .pipe(
                tap(response => {
                    console.log(`🔔 [NotificationHub] Réponse brute:`, response);
                }),
                map(response => {
                    // L'API peut retourner soit un tableau direct, soit un objet avec { value: [...] }
                    const notifications: WorkflowNotification[] = Array.isArray(response) ? response : (response.value || []);
                    return notifications;
                }),
                tap(notifications => {
                    console.log(`🔔 [NotificationHub] ${notifications.length} notifications reçues:`, notifications);
                    this.notificationsSubject.next(notifications);
                    const unreadCount = notifications.filter(n => !n.isRead).length;
                    this.unreadCountSubject.next(unreadCount);
                    console.log(`🔔 [NotificationHub] ${unreadCount} notifications non lues`);
                }),
                catchError(error => {
                    console.error('[NotificationHub] Erreur chargement notifications:', error);
                    return [];
                })
            );
    }

    /**
     * Recharge les notifications manuellement
     */
    refresh(userId: string): void {
        this.loadNotifications(userId).subscribe();
    }

    /**
     * Marque une notification comme lue
     */
    markAsRead(notificationId: string, userId: string): Observable<any> {
        return this.http
            .post(`${this.apiUrl}/${notificationId}/read?userId=${userId}`, {})
            .pipe(
                tap(() => {
                    // Mettre à jour localement
                    const current = this.notificationsSubject.value;
                    const updated = current.map(n =>
                        n.id === notificationId ? { ...n, isRead: true, readAt: new Date().toISOString() } : n
                    );
                    this.notificationsSubject.next(updated);
                    const unreadCount = updated.filter(n => !n.isRead).length;
                    this.unreadCountSubject.next(unreadCount);
                }),
                catchError(error => {
                    console.error('[NotificationHub] Erreur marquage comme lue:', error);
                    throw error;
                })
            );
    }

    /**
     * Marque toutes les notifications comme lues
     */
    markAllAsRead(userId: string): Observable<any> {
        return this.http
            .post(`${this.apiUrl}/read-all?userId=${userId}`, {})
            .pipe(
                tap(() => {
                    // Mettre à jour localement
                    const current = this.notificationsSubject.value;
                    const updated = current.map(n => ({ ...n, isRead: true, readAt: new Date().toISOString() }));
                    this.notificationsSubject.next(updated);
                    this.unreadCountSubject.next(0);
                }),
                catchError(error => {
                    console.error('[NotificationHub] Erreur marquage toutes comme lues:', error);
                    throw error;
                })
            );
    }

    /**
     * Récupère le nombre de notifications non lues
     */
    getUnreadCount(userId: string): Observable<{ count: number }> {
        return this.http
            .get<{ count: number }>(`${this.apiUrl}/unread-count?userId=${userId}`)
            .pipe(
                tap(response => this.unreadCountSubject.next(response.count)),
                catchError(error => {
                    console.error('[NotificationHub] Erreur comptage non lues:', error);
                    return [{ count: 0 }];
                })
            );
    }
}
