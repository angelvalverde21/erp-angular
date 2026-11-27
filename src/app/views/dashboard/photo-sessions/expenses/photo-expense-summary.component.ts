import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CurrencyPipe } from '@angular/common';

@Component({
  selector: 'app-photo-expense-summary', imports: [CurrencyPipe],
  template: `
    <section class="expense-summary-panel" aria-label="Resumen de gastos" [attr.aria-labelledby]="showHeading ? 'expense-summary-heading' : null">
      @if (showHeading) { <header><h2 id="expense-summary-heading"><i class="fa-solid fa-receipt" aria-hidden="true"></i>Resumen de gastos</h2></header> }
      <div class="expense-table-scroll"><table>
        <thead><tr><th class="check-column"><input type="checkbox" aria-label="Seleccionar todas las secciones" [checked]="allSelected" [indeterminate]="someSelected" (change)="toggleAll($any($event.target).checked)"></th><th>Sección</th>@if (plannedTotals) { <th class="amount">Gasto previsto</th> }<th class="amount">{{ expenseLabel }}</th></tr></thead>
        <tbody>@for (section of sections; track section.kind) {
          <tr [class.excluded]="!selected.has(section.kind)">
            <td class="check-column"><input type="checkbox" [id]="'summary-' + section.kind" [checked]="selected.has(section.kind)" (change)="toggle(section.kind, $any($event.target).checked)"></td>
            <th scope="row"><label [for]="'summary-' + section.kind"><i [class]="'fa-solid ' + section.icon" aria-hidden="true"></i>{{ section.label }}</label></th>
            @if (plannedTotals) { <td class="amount">{{ plannedSum(section.kind) === null ? 'Sin previsión' : (plannedSum(section.kind) | currency:'PEN':'symbol':'1.2-2':'es-PE') }}@if (plannedMissing[section.kind] && plannedSum(section.kind) !== null) { <small>{{ plannedMissing[section.kind] }} sin previsión</small> }</td> }
            <td class="amount">{{ sum(purchaseTotals, section.kind) | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</td>
          </tr>
        }</tbody>
        <tfoot><tr aria-live="polite"><th colspan="2">Total seleccionado <small>{{ selected.size }} de {{ sections.length }} secciones</small></th>@if (plannedTotals) { <td class="amount">{{ selectedPlannedTotal === null ? 'Sin previsión' : (selectedPlannedTotal | currency:'PEN':'symbol':'1.2-2':'es-PE') }}@if (selectedMissingPlans && selectedPlannedTotal !== null) { <small>Previsión parcial</small> }</td> }<td class="amount">{{ selectedTotal(purchaseTotals) | currency:'PEN':'symbol':'1.2-2':'es-PE' }}</td></tr></tfoot>
      </table></div>
    </section>`,
  styles: [`
    .expense-summary-panel { margin-top: 20px; background: #fff; border: 1px solid #dce3ed; border-radius: 14px; overflow: hidden; }
    header { padding: 20px 22px; background: #f3effb; border-bottom: 1px solid #dfd5f1; }
    h2 { margin: 0; display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 650; color: #7056b2; }
    .expense-table-scroll { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; color: #405976; }
    th, td { padding: 14px 20px; border-bottom: 1px solid #e5eaf2; text-align: left; }
    thead { background: #f6f7fb; } thead th { font-weight: 600; }
    tbody th { font-weight: 500; } label { display: inline-flex; align-items: center; gap: 10px; cursor: pointer; } label i { width: 18px; color: #77849a; text-align: center; }
    .check-column { width: 24px; padding-right: 0; } input { width: 17px; height: 17px; vertical-align: middle; accent-color: #7056b2; cursor: pointer; }
    .amount { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    tbody .amount small { display: block; margin-top: 4px; font-size: 14px; color: #74839a; }
    .excluded { background: #fafbfc; color: #7c8797; } .excluded .amount { opacity: .65; }
    tfoot { background: #f3effb; color: #604697; } tfoot th, tfoot td { border: 0; font-weight: 700; }
    tfoot td { font-size: 18px; } tfoot small { display: block; margin-top: 4px; font-size: 14px; font-weight: 400; }
    @media(max-width: 650px) { th, td { padding: 12px; } header { padding: 16px; } }
  `],
})
export class PhotoExpenseSummaryComponent implements OnChanges {
  @Input() showHeading = true;
  @Input() expenseLabel = 'Gastos';
  @Input() plannedTotals: Record<string, number | null> | null = null;
  @Input() plannedMissing: Record<string, number> = {};
  @Input() purchaseTotals: Record<string, number> = {};
  @Input() expenseTotals: Record<string, number> = {};
  @Input() sections = [
    { kind: 'task', label: 'Tareas', icon: 'fa-list-check' },
    { kind: 'photographer', label: 'Fotógrafos', icon: 'fa-camera' },
    { kind: 'model', label: 'Modelos', icon: 'fa-user' },
    { kind: 'location', label: 'Locaciones', icon: 'fa-location-dot' },
    { kind: 'general', label: 'Otros gastos', icon: 'fa-receipt' },
  ];
  selected = new Set(this.sections.map(section => section.kind));
  plannedSum(kind: string): number | null {
    const amounts = Object.entries(this.plannedTotals || {}).filter(([key, amount]) => key.startsWith(kind + ':') && amount !== null).map(([, amount]) => Number(amount));
    return amounts.length ? amounts.reduce((cents, amount) => cents + Math.round(amount * 100), 0) / 100 : null;
  }
  get selectedPlannedTotal(): number | null {
    const amounts = [...this.selected].map(kind => this.plannedSum(kind)).filter((amount): amount is number => amount !== null);
    return this.selected.size && !amounts.length ? null : amounts.reduce((cents, amount) => cents + Math.round(amount * 100), 0) / 100;
  }
  get selectedMissingPlans(): number { return [...this.selected].reduce((count, kind) => count + (this.plannedMissing[kind] || 0), 0); }
  ngOnChanges(changes: SimpleChanges): void { if (changes['sections']) this.toggleAll(true); }
  get allSelected(): boolean { return this.selected.size === this.sections.length; }
  get someSelected(): boolean { return this.selected.size > 0 && !this.allSelected; }
  toggle(kind: string, checked: boolean): void { if (checked) this.selected.add(kind); else this.selected.delete(kind); }
  toggleAll(checked: boolean): void { this.selected = new Set(checked ? this.sections.map(section => section.kind) : []); }
  sum(totals: Record<string, number>, kind: string): number {
    return Object.entries(totals).filter(([key]) => key.startsWith(kind + ':')).reduce((cents, [, amount]) => cents + Math.round(Number(amount) * 100), 0) / 100;
  }
  selectedTotal(totals: Record<string, number>): number {
    return this.sections.filter(section => this.selected.has(section.kind)).reduce((cents, section) => cents + Math.round(this.sum(totals, section.kind) * 100), 0) / 100;
  }
}
