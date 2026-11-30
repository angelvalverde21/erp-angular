import { CommonModule } from '@angular/common';
import { ManufactureCollectionBadgeComponent } from '../../components/manufacture-collection-badge/manufacture-collection-badge.component';
import { Component, Input, OnInit, Output, EventEmitter, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import Swal from 'sweetalert2';
import { ManufactureOrderService } from '../manufacture.order.service';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import {
  faScissors, faTape, faEdit,
  faGears, faBoxesStacked, faPlus, faMinus,
  faArrowRightArrowLeft, faTrash, faCartFlatbed,
  faMoneyBill1, faSackDollar
} from '@fortawesome/free-solid-svg-icons';
import { DateShopifyPipe } from '@shared/pipes/date-shopify.pipe';
import { BaseService } from 'src/app/views/base.service';
import { ButtonMenuComponent } from 'src/app/views/shared/components/buttons/button-menu/button-menu.component';

@Component({
  selector: '[app-manufacture-order-index-row]',
  imports: [
    ManufactureCollectionBadgeComponent,
    DateShopifyPipe,
    CommonModule,
    RouterModule,
    ButtonMenuComponent
  ],
  templateUrl: './manufacture-order-index-row.component.html',
  styleUrl: './manufacture-order-index-row.component.scss'
})
export class ManufactureOrderIndexRowComponent implements OnInit {

  faScissors = faScissors;
  faTape = faTape;
  faEdit = faEdit;
  faBoxesStacked = faBoxesStacked;
  faPlus = faPlus;
  faMinus = faMinus;
  faArrowRightArrowLeft = faArrowRightArrowLeft;
  faTrash = faTrash;
  faCartFlatbed = faCartFlatbed;
  faMoneyBill1 = faMoneyBill1;
  faGears = faGears;
  faSackDollar = faSackDollar;

  @Input() manufacture: any;
  @Output() deleted = new EventEmitter<number>();
  deleting = false;
  private readonly orderService = inject(ManufactureOrderService);
  private readonly destroyRef = inject(DestroyRef);
  private destroyed = false;
  async deleteOrder(): Promise<void> {
    if (this.deleting) return;
    this.deleting = true;
    const result = await Swal.fire({ title: '¿Eliminar orden de compra?', text: 'Se eliminarán la orden, sus compras y sus pagos vinculados. Las órdenes con recepciones o movimientos de inventario no se pueden eliminar.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Eliminar orden', cancelButtonText: 'Cancelar', confirmButtonColor: '#bd4657' });
    if (!result.isConfirmed || this.destroyed) { this.deleting = false; return; }
    this.orderService.destroy(this.manufacture.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.deleting = false; this.deleted.emit(this.manufacture.id); },
      error: error => {
        this.deleting = false;
        const message = error?.error?.errors ? Object.values(error.error.errors).flat().join(' ') : error?.error?.message || 'No se pudo eliminar la orden de compra. Intenta nuevamente.';
        void Swal.fire('No se pudo eliminar', message, 'error');
      },
    });
  }

  get updatedDate(): Date | null {
    if (!this.manufacture?.created_at || !this.manufacture?.updated_at) return null;
    const created = new Date(this.manufacture.created_at).getTime();
    const updated = new Date(this.manufacture.updated_at);
    return Number.isFinite(created) && Number.isFinite(updated.getTime()) && created !== updated.getTime() ? updated : null;
  }

  recentUpdateLabel(updated: Date): 'hoy' | 'ayer' | null {
    const dayInLima = (time: number) => Math.floor((time - 5 * 60 * 60 * 1000) / 86400000);
    const daysAgo = dayInLima(Date.now()) - dayInLima(updated.getTime());
    return daysAgo === 0 ? 'hoy' : daysAgo === 1 ? 'ayer' : null;
  }

  store: string | null = "";

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private _base: BaseService
  ) {
    this.destroyRef.onDestroy(() => this.destroyed = true);

    this.store = this._base.store;

  }


  menus: any[] = [];

  link_base: string[] = [];

  ngOnInit() {

    this.store = this._base.storeName ?? '';

    this.link_base = ['/', this.store, 'dashboard', 'manufactures', 'orders', this.manufacture.id];

    this.menus = [
      {
        label: 'Resumen',
        icon: this.faGears,
        routerLink: this.link_base,
        divider: true
      },
      {
        label: 'Pedido Inicial',
        icon: this.faScissors,
        routerLink: [...this.link_base, 'variants']
      },
      {
        label: 'Pagos',
        icon: this.faSackDollar,
        routerLink: [...this.link_base, 'payments']
      },
      {
        label: 'Recepciones',
        icon: this.faArrowRightArrowLeft,
        routerLink: [...this.link_base, 'kardexes']
      }
    ];
  }

  get variantLink() {
    return [...this.link_base];
  }

  cost(manufacture: any) {
    return manufacture.sum_variants > 0 ? (manufacture.sum_purchases / manufacture.sum_variants) : 0;
  }

  link: any;

  getProgress(manufacture: any): number {
    if (!manufacture?.sum_variants || manufacture.sum_variants <= 0) {
      return 0;
    }

    const result =
      (manufacture.sum_variants - manufacture.sum_kardexes) /
      manufacture.sum_variants;

    return Math.round(result * 100); // porcentaje
  }

}
