import { inject, Injectable, InjectionToken } from '@angular/core';
import { map, Observable } from 'rxjs';
import { EmployeeService } from './employee.service';

export interface SalesPeriod { start_date: string; end_date: string }
export interface EmployeeSale {
  id: string;
  name: string;
  date: string;
  total: number;
  shipping: number;
}
export interface EmployeeSalesSource {
  load(employeeId: number, period: SalesPeriod): Observable<EmployeeSale[]>;
}

export function currentSalesMonth(today = new Date()): SalesPeriod {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(today);
  const value = (type: string) => parts.find(part => part.type === type)!.value;
  const month = `${value('year')}-${value('month')}`;
  return { start_date: `${month}-01`, end_date: `${month}-${value('day')}` };
}

export function salesTotals(orders: EmployeeSale[], rate = 2) {
  const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
  const total = round(orders.reduce((sum, order) => sum + order.total, 0));
  const shipping = round(orders.reduce((sum, order) => sum + order.shipping, 0));
  const sales = round(orders.reduce((sum, order) => sum + order.total - order.shipping, 0));
  return { count: orders.length, total, shipping, sales, rate, commission: round(sales * rate / 100) };
}

@Injectable({ providedIn: 'root' })
export class ShopifyEmployeeSalesSource implements EmployeeSalesSource {
  private readonly employees = inject(EmployeeService);

  load(employeeId: number, period: SalesPeriod): Observable<EmployeeSale[]> {
    return this.employees.ordersSearch(employeeId, period).pipe(map((response: any) => {
      if (!Array.isArray(response.items)) throw new Error('Invalid sales report response');
      return response.items.map((order: any) => ({
        id: order.id, name: order.name, date: order.createdAt,
        total: Number(order.totalPriceSet?.shopMoney?.amount ?? 0),
        shipping: Number(order.totalShippingPriceSet?.shopMoney?.amount ?? 0),
      }));
    }));
  }
}

// Replace this provider with an ERP adapter returning EmployeeSale[] when ERP becomes authoritative.
// The report UI and commission calculation do not depend on Shopify's response format.
export const EMPLOYEE_SALES_SOURCE = new InjectionToken<EmployeeSalesSource>('EmployeeSalesSource', {
  providedIn: 'root', factory: () => inject(ShopifyEmployeeSalesSource),
});
