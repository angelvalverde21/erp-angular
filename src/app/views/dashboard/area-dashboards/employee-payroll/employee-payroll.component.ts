import { Component, Input } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { EmployeePayrollSummary } from './employee-payroll.model';

@Component({
  selector: 'app-employee-payroll',
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './employee-payroll.component.html',
  styleUrl: './employee-payroll.component.scss',
})
export class EmployeePayrollComponent {
  @Input({ required: true }) summary!: EmployeePayrollSummary;
  @Input({ required: true }) store = '';
  get orderedItems() {
    return this.summary.available ? [...this.summary.items].sort((a, b) => Number(!a.amounts) - Number(!b.amounts)) : [];
  }
  pendingLabel(reason: string | null): string {
    if (reason === 'Sin sueldo configurado') return 'Sin sueldo';
    if (reason === 'Sin asistencias ni horario para calcular') return 'Sin asistencias';
    return 'Por revisar';
  }
}
