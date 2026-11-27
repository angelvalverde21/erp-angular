import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PhotoDialogComponent } from '../shared/photo-dialog/photo-dialog.component';
import { PhotoExpenseService } from './photo-expense.service';
import { PhotoExpenseTarget } from './photo-expense.model';
import { photoSessionError } from '../photo-session.model';

@Component({
  selector: 'app-photo-section-purchases',
  imports: [PhotoDialogComponent, CurrencyPipe, DatePipe],
  template: `
    <app-photo-dialog [title]="'Gastos · ' + title" icon="fa-receipt" [autoOpen]="true" (closed)="closed.emit()">
      @if (loading) { <p role="status">Cargando gastos…</p> }
      @else if (error) { <p role="alert">{{ error }}</p><button type="button" class="button" (click)="load()">Reintentar</button> }
      @else {
        <div class="section-purchases-scroll"><table class="section-purchases-table">
          <thead><tr><th>Compra / conceptos</th><th>{{ kind === 'task' ? 'Tarea / proveedor' : 'Nombre' }}</th><th>Fecha</th><th class="amount">Importe</th><th class="amount">Con comprobante</th><th>Acciones</th></tr></thead>
          <tbody>@for (purchase of purchases; track purchase.id) {
            <tr><td><strong>Compra #{{ purchase.id }}</strong>@for (item of purchase.items || []; track $index) { <small>{{ item.name }}</small> }</td>
              <td>{{ names[purchase.photo_source_id] || purchase.photo_recipient_name || 'Sin nombre' }}@if (kind === 'task') { <small>{{ purchase.photo_recipient_name }}</small> }</td>
              <td>{{ (purchase.purchase_start || purchase.created_at) | date:'dd/MM/yyyy' }}</td>
              <td class="amount">{{ amount(purchase) | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</td>
              <td class="amount">{{ paid(purchase) | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</td>
              <td><button type="button" class="button" (click)="select.emit({ kind: kind, id: purchase.photo_source_id, name: names[purchase.photo_source_id] || purchase.photo_recipient_name || 'Compra', history: true, purchaseId: purchase.id })"><i class="fa-solid fa-receipt" aria-hidden="true"></i>Ver compra</button></td></tr>
          } @empty { <tr><td colspan="6">No hay gastos registrados en esta sección.</td></tr> }</tbody>
          <tfoot><tr><th colspan="3">Total de gastos</th><td class="amount">{{ total | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</td><td class="amount">{{ totalPaid | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</td><td></td></tr></tfoot>
        </table></div>
      }
    </app-photo-dialog>`,
  styles: [`
    .section-purchases-scroll { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { padding: 12px; text-align: left; border-bottom: 1px solid #dfe5ee; }
    th { background: #f0edf7; } small { display: block; margin-top: 5px; color: #65748b; font-size: 14px; }
    .amount { text-align: right; white-space: nowrap; } tfoot { font-weight: 700; }
    .button { display: inline-flex; align-items: center; gap: 8px; padding: 9px 12px; border: 1px solid #dbe3ee; border-radius: 8px; background: white; color: #405976; white-space: nowrap; cursor: pointer; }
  `],
})
export class PhotoSectionPurchasesComponent implements OnInit {
  @Input({ required: true }) sessionId!: number;
  @Input({ required: true }) kind!: PhotoExpenseTarget['kind'];
  @Input() title = '';
  @Input() names: Record<number, string> = {};
  @Output() closed = new EventEmitter<void>();
  @Output() select = new EventEmitter<PhotoExpenseTarget>();
  private readonly api = inject(PhotoExpenseService);
  private readonly destroyRef = inject(DestroyRef);
  loading = false; error = ''; purchases: any[] = []; total = 0; totalPaid = 0;
  ngOnInit(): void { this.load(); }
  amount(purchase: any): number { return (purchase.items || []).reduce((sum: number, item: any) => sum + Math.round(Number(item.quantity) * Number(item.price) * 100), 0) / 100; }
  paid(purchase: any): number { return (purchase.payments || []).filter((payment: any) => payment.status === 'paid').reduce((sum: number, payment: any) => sum + Math.round(Number(payment.amount) * 100) * (payment.direction === 'in' ? -1 : 1), 0) / 100; }
  load(): void {
    if (this.loading) return;
    this.loading = true; this.error = '';
    this.api.sectionContext(this.sessionId, this.kind).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => { this.purchases = data.purchases; this.total = data.total_purchases; this.totalPaid = data.total_paid; this.loading = false; },
      error: error => { this.error = photoSessionError(error); this.loading = false; },
    });
  }
}
