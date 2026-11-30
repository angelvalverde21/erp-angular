import { Component, inject, Input, OnChanges, OnDestroy, SimpleChanges } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Subscription } from 'rxjs';
import { currentSalesMonth, EMPLOYEE_SALES_SOURCE, EmployeeSale, salesTotals } from './employee-sales-report.service';

@Component({
  selector: 'app-employee-sales-report',
  imports: [CurrencyPipe, DatePipe],
  styleUrl: './employee-edit-page/employee-salary-index/employee-salary-index.component.scss',
  template: `
    <section class="personnel-card mb-3" aria-label="Reporte de ventas del mes">
      <header class="personnel-card-header">
        <div><span class="personnel-eyebrow">Mes en curso</span><h2>Reporte de ventas</h2>
          <p>{{ period.start_date | date:'dd/MM/yyyy' }} al {{ period.end_date | date:'dd/MM/yyyy' }}</p>
          @if (salesTags) { <p>Etiquetas de búsqueda: <strong>{{ salesTags }}</strong></p> }
        </div>
        <button class="personnel-button" type="button" [disabled]="loading" (click)="load()">Actualizar ventas</button>
      </header>
      @if (loading) {
        <div class="personnel-empty" role="status">Consultando ventas del mes…</div>
      } @else if (error) {
        <div class="personnel-empty" role="alert">{{ error }} <button class="personnel-button" (click)="load()">Reintentar</button></div>
      } @else {
        <div class="fortnight-metrics">
          <div><span>Pedidos</span><strong>{{ totals.count }}</strong></div>
          <div><span>Envíos excluidos</span><strong>{{ totals.shipping | currency:'PEN':'symbol':'1.2-2' }}</strong></div>
          <div><span>Ventas sin envío</span><strong>{{ totals.sales | currency:'PEN':'symbol':'1.2-2' }}</strong></div>
          <div><span>Comisión (2%)</span><strong>{{ totals.commission | currency:'PEN':'symbol':'1.2-2' }}</strong></div>
        </div>
        <div class="personnel-card-footer"><span class="personnel-muted">Comisión = (total cobrado − envíos) × 2%. Se muestra por separado del pago por asistencias.</span></div>
        @if (showTotalPay) {
          <section class="p-3" aria-label="Pago total de fin de mes">
            <h3 class="fs-6">Pago total de fin de mes</h3>
            @if (totalPay !== null) {
              <div class="fortnight-metrics">
                <div><span>Neto por asistencias de la quincena</span><strong>{{ attendancePay | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</strong></div>
                <div><span>Comisión mensual (2%)</span><strong>{{ totals.commission | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</strong></div>
                <div><span>Total a pagar</span><strong class="text-success">{{ totalPay | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</strong></div>
              </div>
            } @else { <p>Faltan importes de asistencias para calcular el pago total.</p> }
          </section>
        }
        @if (orders.length) {
          <details class="p-3"><summary>Ver {{ orders.length }} pedidos</summary>
            <div class="table-responsive mt-3"><table class="table mb-0">
              <thead><tr><th>Pedido</th><th>Fecha</th><th class="text-end">Venta sin envío</th><th class="text-end">Comisión (2%)</th></tr></thead>
              <tbody>@for (order of orders; track order.id) {
                <tr><td>{{ order.name }}</td><td>{{ order.date | date:'dd/MM/yyyy':'-0500' }}</td>
                  <td class="text-end">{{ order.total - order.shipping | currency:'PEN':'symbol':'1.2-2' }}</td>
                  <td class="text-end">{{ (order.total - order.shipping) * 0.02 | currency:'PEN':'symbol':'1.2-2' }}</td></tr>
              }</tbody>
            </table></div>
          </details>
        } @else {
          <div class="personnel-empty">No hay ventas que cumplan los criterios del reporte en este período.</div>
        }
      }
    </section>
  `,
})
export class EmployeeSalesReportComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) employeeId!: number;
  @Input() salesTags = '';
  @Input() attendancePay: number | null = null;
  @Input() showTotalPay = false;
  get totalPay(): number | null {
    return this.attendancePay === null || !Number.isFinite(this.attendancePay) ? null
      : (Math.round(this.attendancePay * 100) + Math.round(this.totals.commission * 100)) / 100;
  }
  private readonly source = inject(EMPLOYEE_SALES_SOURCE);
  private request?: Subscription;
  period = currentSalesMonth();
  orders: EmployeeSale[] = [];
  totals = salesTotals([]);
  loading = false;
  error = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['employeeId'] || changes['salesTags']) this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.period = currentSalesMonth();
    this.loading = true;
    this.error = '';
    this.orders = [];
    this.totals = salesTotals([]);
    this.request = this.source.load(this.employeeId, this.period).subscribe({
      next: orders => {
        this.orders = orders;
        this.totals = salesTotals(orders);
        this.loading = false;
      },
      error: () => {
        this.error = 'No se pudo cargar el reporte de ventas. Inténtalo nuevamente.';
        this.loading = false;
      },
    });
  }

  ngOnDestroy(): void { this.request?.unsubscribe(); }
}
