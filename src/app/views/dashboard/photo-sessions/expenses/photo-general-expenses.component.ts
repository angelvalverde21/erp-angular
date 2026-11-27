import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PurchaseIndexComponent } from '../../purchases/purchase-index/purchase-index.component';
import { PhotoExpenseService } from './photo-expense.service';
import { PhotoExpenseContext, PhotoExpenseTarget } from './photo-expense.model';
import { photoSessionError } from '../photo-session.model';

@Component({
  selector: 'app-photo-general-expenses', imports: [PurchaseIndexComponent],
  template: `
    <section class="panel">
      <header class="panel-header"><div><h2><i class="fa-solid fa-receipt" aria-hidden="true"></i>Gastos generales</h2><p>Registra alimentación, transporte y otros gastos de la sesión.</p></div></header>
      <div class="general-expenses-body">
        @if (!sessionId) { <p>Guarda la sesión para registrar sus gastos generales.</p> }
        @if (loading) { <p role="status">Actualizando gastos…</p> }
        @if (error) { <div role="alert" class="error">{{ error }}<button type="button" class="button" (click)="load()">Reintentar</button></div> }
        @if (context; as current) {
          <app-purchase-index [purchases]="current.purchases" purchaseable_type="photo_session" [purchaseable_id]="sessionId" [photoSource]="current.source" [productionView]="true" [compactHeader]="true" stageName="Gastos generales" (purchasesChanged)="load()" />
        }
      </div>
    </section>`,
  styleUrls: ['../photo-session.scss'],
  styles: [`
    :host { --photo-accent: #7056b2; --photo-tint: #f3effb; --photo-line: #dfd5f1; }
    .panel-header { background: var(--photo-tint); border-bottom: 1px solid var(--photo-line); }
    .panel-header h2 { color: var(--photo-accent); font-size: 16px; }
    .panel-header p { font-size: 14px; }
    .general-expenses-body { padding: 20px; min-width: 0; }
  `],
})
export class PhotoGeneralExpensesComponent implements OnInit {
  @Input({ required: true }) sessionId!: number;
  @Output() changed = new EventEmitter<{ target: PhotoExpenseTarget; total: number; cost: number }>(true);
  private readonly api = inject(PhotoExpenseService);
  private readonly destroyRef = inject(DestroyRef);
  context: PhotoExpenseContext | null = null;
  loading = false; error = '';
  ngOnInit(): void { this.load(); }
  load(): void {
    if (!this.sessionId || this.loading) return;
    this.loading = true; this.error = '';
    const target: PhotoExpenseTarget = { kind: 'general', id: this.sessionId, name: 'Gastos generales' };
    this.api.context(this.sessionId, target).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => { this.context = data; this.loading = false; this.changed.emit({ target, total: data.total_paid, cost: data.total_purchases }); },
      error: error => { this.error = photoSessionError(error); this.loading = false; },
    });
  }
}
