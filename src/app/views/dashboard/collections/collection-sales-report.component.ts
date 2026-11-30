import { Component, Input, OnChanges, OnDestroy, inject } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BaseService } from '../../base.service';
import { Subscription } from 'rxjs';
import { CollectionService } from './collection.service';
import { CollectionSalesReport } from './collection-sales-report.model';
import { ImagePreviewComponent } from '../../shared/components/image-preview/image-preview.component';

@Component({
  selector: 'app-collection-sales-report', standalone: true, imports: [FormsModule, CurrencyPipe, DatePipe, RouterLink, ImagePreviewComponent],
  template: `
    <section aria-label="Ventas de productos de la colección">
      <div class="heading"><h2>Ventas de la colección</h2><button type="button" class="btn btn-outline-secondary" (click)="load()" [disabled]="loading"><i class="fa-solid fa-rotate" aria-hidden="true"></i> Actualizar</button></div>
      <form class="filters" (ngSubmit)="load(1)">
        <label>Desde<input class="form-control" type="date" name="from" [(ngModel)]="from"></label>
        <label>Hasta<input class="form-control" type="date" name="to" [(ngModel)]="to"></label>
        <label class="search">Pedido, nombre del cliente o producto, variante o SKU<input class="form-control" type="search" name="q" [(ngModel)]="q" placeholder="Buscar ventas"></label>
        <button class="btn btn-dark" [disabled]="loading"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i> Buscar</button>
        <button type="button" class="btn" [class.btn-primary]="grouped" [class.btn-outline-secondary]="!grouped" [attr.aria-pressed]="grouped" [disabled]="loading" (click)="toggleGrouping()"><i class="fa-solid fa-layer-group" aria-hidden="true"></i> {{ grouped ? 'Desagrupar' : 'Agrupar' }}</button>
      </form>
      @if (error) { <p role="alert" class="text-danger">{{ error }}</p> }
      @if (loading) { <p role="status">Consultando ventas…</p> }
      @if (report; as r) {
        <div class="totals">
          <div><span>Ventas netas</span><strong>{{ r.summary.total_sales === null ? '—' : (r.summary.total_sales | currency:'PEN':'symbol':'1.2-2':'es-PE') }}</strong></div>
          <div><span>Pedidos</span><strong>{{ r.summary.orders_count ?? '—' }}</strong></div>
          <div><span>Productos / variantes</span><strong>{{ r.summary.products_count }} / {{ r.summary.variants_count }}</strong></div>
          <div><span>Unidades vendidas</span><strong>{{ r.summary.units }}</strong></div>
        </div>
        <p class="explanation">Solo artículos de esta colección. Importes en soles, con descuentos y sin unidades devueltas; no incluyen envío ni otros productos del pedido.</p>
        @if (!r.summary.sales_available) { <p role="alert">La fuente de pedidos no está disponible.</p> }
        @if (r.coverage.unlinked_variants || r.coverage.ambiguous_variants || r.coverage.excluded_currency_lines) {
          <details class="coverage"><summary>Cobertura del reporte</summary><p>{{ r.coverage.unlinked_variants }} variantes sin vínculo a Shopify; {{ r.coverage.ambiguous_variants }} vínculos duplicados; {{ r.coverage.excluded_currency_lines }} líneas en otra moneda excluidas. Los artículos importados necesitan un vínculo de variante único para identificarse.</p></details>
        }
        @if (r.grouped) { <p class="explanation">Agrupado por producto, talla y color. Cantidades de todas las ventas filtradas, ordenadas de mayor a menor. El precio unitario es el promedio de venta.</p> }
        <div class="table-responsive"><table class="table align-middle"><thead><tr>@if (!r.grouped) { <th>Pedido / fecha</th> }<th>Producto</th><th>Talla / color / SKU</th><th class="numeric">{{ r.grouped ? 'Cantidad total' : 'Cantidad' }}</th><th class="numeric">{{ r.grouped ? 'Precio unitario promedio' : 'Precio final unitario' }}</th><th class="numeric">Venta neta</th>@if (!r.grouped) { <th>Detalle</th> }</tr></thead><tbody>
          @for (item of r.items; track item.key) {
            <tr>@if (!r.grouped) { <td><strong>{{ item.order_name }}</strong><small>{{ item.customer_name || 'Sin cliente' }}</small><small>{{ item.date | date:'dd/MM/yyyy HH:mm':'-0500' }}</small></td> }<td><div class="d-flex align-items-center gap-3"><app-image-preview [image]="item.image" [title]="item.product" [height]="64" [width]="52" objectFit="contain" [previewSize]="560" previewVariant="large"></app-image-preview><span>{{ item.product }}</span></div></td><td>{{ item.variant || 'Sin opciones' }}<small>{{ item.sku }}</small></td><td class="numeric"><strong>{{ item.quantity }}</strong>@if (r.grouped) { <small>{{ item.orders_count }} pedidos</small> }</td><td class="numeric">{{ item.unit_price | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</td><td class="numeric"><strong>{{ item.amount | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</strong></td>@if (!r.grouped) { <td><a class="btn btn-outline-secondary" [routerLink]="orderLink(item)" aria-label="Ver pedido completo"><i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a></td> }</tr>
          } @empty { <tr><td [attr.colspan]="r.grouped ? 5 : 7" class="empty">No hay ventas identificadas para este período y búsqueda.</td></tr> }
        </tbody><tfoot><tr><th [attr.colspan]="r.grouped ? 2 : 3">Total de todas las ventas filtradas</th><td class="numeric"><strong>{{ r.summary.units }}</strong></td><td></td><td class="numeric"><strong>{{ r.summary.total_sales === null ? '—' : (r.summary.total_sales | currency:'PEN':'symbol':'1.2-2':'es-PE') }}</strong></td>@if (!r.grouped) { <td></td> }</tr></tfoot></table></div>
        <div class="pagination-bar"><span>{{ r.total }} {{ r.grouped ? 'variantes' : 'líneas' }} · Página {{ r.current_page }} de {{ r.last_page }}</span><div><button type="button" class="btn btn-outline-secondary" [disabled]="loading || r.current_page <= 1" (click)="load(r.current_page - 1)">Anterior</button><button type="button" class="btn btn-outline-secondary" [disabled]="loading || r.current_page >= r.last_page" (click)="load(r.current_page + 1)">Siguiente</button></div></div>
      }
    </section>`,
  styles: [`:host{display:block;margin-bottom:24px}section{background:white;border:1px solid #d9dfea;border-radius:12px;padding:20px;font-size:14px}.heading,.pagination-bar{display:flex;align-items:center;justify-content:space-between;gap:16px}h2{font-size:18px;margin:0}.filters{display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin:20px 0}.filters label{display:grid;gap:6px;margin:0}.search{flex:1;min-width:220px}.totals{display:grid;grid-template-columns:repeat(4,1fr);background:#f5f2fb;border-radius:8px;padding:16px;gap:16px}.totals span,small{display:block;color:#6b7280;font-size:13px}.totals strong{display:block;font-size:22px;margin-top:6px}.explanation,.coverage{color:#697386;margin:14px 0}.coverage p{margin:8px 0}.table{margin-bottom:0;font-size:14px}.table th{background:#f3f4f8;color:#536174;font-weight:600}.table td,.table th{padding:14px;border-color:#e0e5ef}.numeric{text-align:right;white-space:nowrap}tfoot{background:#f5f2fb}.empty{text-align:center;padding:28px!important;color:#697386}.pagination-bar{margin-top:16px;color:#697386}.pagination-bar>div{display:flex;gap:8px}.btn{font-size:14px;min-height:40px}small{margin-top:5px}@media(max-width:650px){.totals{grid-template-columns:1fr 1fr}.filters label{flex:1}.pagination-bar{flex-wrap:wrap}}`]
})
export class CollectionSalesReportComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) collectionId!: number;
  @Input() defaultFrom: string | null = null;
  private service = inject(CollectionService);
  private base = inject(BaseService);
  orderLink(item: CollectionSalesReport['items'][number]): string[] { return ['/', this.base.store ?? '', 'dashboard', ...(item.source === 'imports' ? ['initial-import', 'orders'] : ['orders-next']), String(item.order_id)]; }
  private request?: Subscription;
  report: CollectionSalesReport | null = null;
  loading = false; error = ''; from = ''; to = ''; q = '';
  grouped = false;
  toggleGrouping(): void { this.grouped = !this.grouped; this.load(1); }
  ngOnChanges(): void { this.from = this.defaultFrom?.slice(0, 10) ?? ''; this.to = ''; this.q = ''; this.report = null; this.load(1); }
  load(page = this.report?.current_page ?? 1): void {
    if (!this.collectionId) return;
    this.request?.unsubscribe(); this.loading = true; this.error = '';
    this.request = this.service.salesReport(this.collectionId, { from: this.from, to: this.to, q: this.q, page, ...(this.grouped ? { group_by: 'variant' as const } : {}) }).subscribe({
      next: response => { this.report = response.data; this.loading = false; },
      error: () => { this.error = 'No se pudieron consultar las ventas. Revisa las fechas e intenta nuevamente.'; this.loading = false; }
    });
  }
  ngOnDestroy(): void { this.request?.unsubscribe(); }
}
