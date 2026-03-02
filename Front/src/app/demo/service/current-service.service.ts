import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { delay, map, tap } from 'rxjs/operators';
import { environment } from 'src/environments/environment';

export type ServiceStatus = 'active' | 'inactive';

export interface MedicalService {
    id: string;
    name: string;
    staffCount: number;
    icon: string;
    status: ServiceStatus;
    isFavorite: boolean;
}

export interface ServiceDashboardSnapshot {
    serviceLabel: string;
    weekLabel: string;
    occupancyRate: number;
    conflictCount: number;
    pendingValidations: number;
    openPositions: number;
    multiplier: number;
}

@Injectable({
    providedIn: 'root'
})
export class CurrentServiceService {
    private readonly apiUrl = `${environment.apiBaseUrl}/api/structure/services`;

    private readonly allServices: MedicalService[] = [
        { id: 'cardiologie', name: 'Cardiologie', staffCount: 18, icon: 'pi pi-heart-fill', status: 'active', isFavorite: true },
        { id: 'radiologie', name: 'Radiologie', staffCount: 12, icon: 'pi pi-images', status: 'active', isFavorite: false },
        { id: 'urgences', name: 'Urgences', staffCount: 25, icon: 'pi pi-bolt', status: 'active', isFavorite: true },
        { id: 'chirurgie', name: 'Chirurgie', staffCount: 22, icon: 'pi pi-wrench', status: 'active', isFavorite: false },
        { id: 'pediatrie', name: 'Pédiatrie', staffCount: 15, icon: 'pi pi-users', status: 'active', isFavorite: false },
        { id: 'gynecologie', name: 'Gynécologie', staffCount: 10, icon: 'pi pi-user-plus', status: 'active', isFavorite: false },
        { id: 'neurologie', name: 'Neurologie', staffCount: 8, icon: 'pi pi-sun', status: 'active', isFavorite: false },
        { id: 'oncologie', name: 'Oncologie', staffCount: 14, icon: 'pi pi-shield', status: 'active', isFavorite: false },
        { id: 'reanimation', name: 'Réanimation', staffCount: 20, icon: 'pi pi-heart', status: 'active', isFavorite: false },
        { id: 'laboratoire', name: 'Laboratoire', staffCount: 9, icon: 'pi pi-flask', status: 'inactive', isFavorite: false }
    ];

    private readonly superUserOption: MedicalService = {
        id: 'all',
        name: 'Tous les services',
        staffCount: 153,
        icon: 'pi pi-sitemap',
        status: 'active',
        isFavorite: false
    };

    private readonly currentServiceSubject = new BehaviorSubject<MedicalService>(this.allServices[0]);
    private readonly servicesSubject = new BehaviorSubject<MedicalService[]>(this.resolveServicesForRole());
    private readonly loadingSubject = new BehaviorSubject<boolean>(false);
    private readonly servicesFromApiSubject = new BehaviorSubject<boolean>(false);
    private readonly cache = new Map<string, ServiceDashboardSnapshot>();

    readonly currentService$ = this.currentServiceSubject.asObservable();
    readonly services$ = this.servicesSubject.asObservable();
    readonly isLoading$ = this.loadingSubject.asObservable();
    readonly servicesFromApi$ = this.servicesFromApiSubject.asObservable();

    constructor(private readonly http: HttpClient) {
        const initialList = this.servicesSubject.value;
        this.currentServiceSubject.next(initialList[0]);
        this.loadServicesFromApi();
    }

    get currentService(): MedicalService {
        return this.currentServiceSubject.value;
    }

    setCurrentService(serviceId: string): void {
        const target = this.servicesSubject.value.find(service => service.id === serviceId);
        if (!target || target.id === this.currentService.id) {
            return;
        }
        this.loadingSubject.next(true);
        this.currentServiceSubject.next(target);
    }

    markLoadingDone(): void {
        this.loadingSubject.next(false);
    }

    toggleFavorite(serviceId: string): void {
        const updated = this.servicesSubject.value.map(service => {
            if (service.id !== serviceId || service.id === 'all') {
                return service;
            }
            return { ...service, isFavorite: !service.isFavorite };
        });
        this.servicesSubject.next(updated);
        const selectedUpdated = updated.find(service => service.id === this.currentService.id);
        if (selectedUpdated) {
            this.currentServiceSubject.next(selectedUpdated);
        }
    }

    searchServices(term: string): Observable<MedicalService[]> {
        const lower = term.trim().toLowerCase();
        return this.services$.pipe(
            map(services => {
                if (!lower) {
                    return services;
                }
                return services.filter(service => service.name.toLowerCase().includes(lower));
            })
        );
    }

    loadDashboardSnapshot(serviceId: string): Observable<ServiceDashboardSnapshot> {
        const cached = this.cache.get(serviceId);
        if (cached) {
            return of(cached).pipe(
                delay(120),
                tap(() => this.loadingSubject.next(false))
            );
        }

        const created = this.buildSnapshot(serviceId);
        return of(created).pipe(
            delay(420),
            tap(snapshot => {
                this.cache.set(serviceId, snapshot);
                this.loadingSubject.next(false);
            })
        );
    }

    private resolveServicesForRole(): MedicalService[] {
        const role = (localStorage.getItem('role') || '').toUpperCase();
        const canSeeAll = ['ADMIN', 'SUPER_ADMIN', 'RH'].includes(role);
        if (canSeeAll) {
            return [this.superUserOption, ...this.allServices];
        }
        return [this.allServices[0]];
    }

    private loadServicesFromApi(): void {
        this.http.get<any[]>(this.apiUrl).subscribe({
            next: (services) => {
                const mapped = (services || []).map((service, index) => ({
                    id: String(service.id ?? service.code ?? `service-${index + 1}`),
                    name: String(service.nom ?? service.name ?? `Service ${index + 1}`),
                    staffCount: Number(service.effectif?.total ?? service.effectifTotal ?? 0),
                    icon: 'pi pi-briefcase',
                    status: (String(service.statut ?? 'ACTIF').toUpperCase() === 'INACTIF' ? 'inactive' : 'active') as ServiceStatus,
                    isFavorite: false
                } as MedicalService));

                if (mapped.length === 0) {
                    return;
                }

                const role = (localStorage.getItem('role') || '').toUpperCase();
                const canSeeAll = ['ADMIN', 'SUPER_ADMIN', 'RH'].includes(role);
                const resolved = canSeeAll ? [this.superUserOption, ...mapped] : [mapped[0]];

                this.servicesSubject.next(resolved);
                this.servicesFromApiSubject.next(true);

                const currentId = this.currentServiceSubject.value?.id;
                const nextCurrent = resolved.find(service => service.id === currentId) ?? resolved[0];
                this.currentServiceSubject.next(nextCurrent);
            },
            error: () => {
                this.servicesFromApiSubject.next(false);
            }
        });
    }

    private buildSnapshot(serviceId: string): ServiceDashboardSnapshot {
        const service = this.servicesSubject.value.find(item => item.id === serviceId) ?? this.allServices[0];
        const baseSeed = service.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
        const multiplier = service.id === 'all' ? 1.4 : 0.85 + (baseSeed % 30) / 100;

        return {
            serviceLabel: service.name,
            weekLabel: this.createWeekLabel(),
            occupancyRate: Math.min(98, Math.round(72 * multiplier)),
            conflictCount: Math.max(1, Math.round(4 / multiplier)),
            pendingValidations: Math.max(1, Math.round(3 * multiplier)),
            openPositions: Math.max(0, Math.round(5 / multiplier)),
            multiplier
        };
    }

    private createWeekLabel(): string {
        const now = new Date();
        const weekNumber = Math.ceil((((now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / 86400000) + new Date(now.getFullYear(), 0, 1).getDay() + 1) / 7);
        return `Semaine ${weekNumber} - ${now.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}`;
    }
}