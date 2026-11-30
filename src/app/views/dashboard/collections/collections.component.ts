import { CollectionSalesReportComponent } from './collection-sales-report.component';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, firstValueFrom, Subject, takeUntil } from 'rxjs';
import { BaseService } from '../../base.service';
import { CollectionService } from './collection.service';
import { CollectionRecord, CollectionProcess, CollectionWorkspace, CollectionManufactureVariant, CollectionInventoryReview } from './collection.model';
import { PurchaseIndexComponent } from '../purchases/purchase-index/purchase-index.component';
import { PhotoExpenseSummaryComponent } from '../photo-sessions/expenses/photo-expense-summary.component';
import { todayInLima } from '@shared/components/delivery-tracking/delivery-tracking.model';

@Component({
  selector: 'app-collections', standalone: true, imports: [CollectionSalesReportComponent, PhotoExpenseSummaryComponent, FormsModule, NgbDropdownModule, RouterLink, CurrencyPipe, DatePipe, PurchaseIndexComponent],
  templateUrl: './collections.component.html', styleUrl: './collections.component.scss',
})
export class CollectionsComponent implements OnInit, OnDestroy {
  private readonly service = inject(CollectionService);
  private readonly base = inject(BaseService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy$ = new Subject<void>();
  private version = 0;
  private optionVersion = 0;
  private destroyed = false;
  private routeInitialized = false;
  @ViewChild('editor') editor?: ElementRef<HTMLDialogElement>;
  @ViewChild('inventoryEditor') inventoryEditor?: ElementRef<HTMLDialogElement>;
  inventoryBusy = false; inventoryError = ''; inventoryReview: CollectionInventoryReview | null = null;
  reviewedInventoryIds = new Set<number>();
  get reviewedInventoryItems(): CollectionInventoryReview['items'] { return this.inventoryReview?.items.filter(item => this.reviewedInventoryIds.has(item.variant_id)) ?? []; }
  get reviewedInventoryUnits(): number { return this.reviewedInventoryItems.reduce((sum, item) => sum + item.export_units, 0); }
  get allReviewedInventorySelected(): boolean { return !!this.inventoryReview?.items.length && this.reviewedInventoryIds.size === this.inventoryReview.items.length; }
  toggleReviewedInventory(id: number): void {
    if (this.inventoryBusy) return;
    this.reviewedInventoryIds.has(id) ? this.reviewedInventoryIds.delete(id) : this.reviewedInventoryIds.add(id);
  }
  toggleAllReviewedInventory(): void {
    if (this.inventoryBusy) return;
    this.reviewedInventoryIds = this.allReviewedInventorySelected ? new Set() : new Set(this.inventoryReview?.items.map(item => item.variant_id));
  }
  async prepareInventoryExport(): Promise<void> {
    if (this.inventoryBusy || !this.collectionId || !this.selectedInventoryVariantIds.size) return;
    if (this.selectedInventoryVariantIds.size > 250) { this.inventoryError = 'Selecciona hasta 250 variantes por envío.'; return; }
    const id = this.collectionId;
    const ids = [...this.selectedInventoryVariantIds];
    const percentage = this.inventoryPercentage;
    this.inventoryBusy = true; this.inventoryError = ''; this.notice = '';
    try {
      // Refresh persisted quantities before review so a stale tab cannot display a different total.
      const current = await firstValueFrom(this.service.workspace(id).pipe(takeUntil(this.destroy$)));
      if (this.destroyed || this.collectionId !== id) return;
      this.workspace = current.data;
      const response = await firstValueFrom(this.service.previewInventory(id, ids, percentage).pipe(takeUntil(this.destroy$)));
      if (!this.destroyed && this.collectionId === id) {
        this.inventoryReview = response.data;
        this.reviewedInventoryIds = new Set(response.data.items.map(item => item.variant_id));
        this.inventoryEditor?.nativeElement.showModal();
      }
    } catch (error) { if (!this.destroyed) this.inventoryError = this.message(error); }
    finally { this.inventoryBusy = false; }
  }
  async confirmInventoryExport(): Promise<void> {
    if (this.inventoryBusy || !this.inventoryReview || !this.collectionId || !this.reviewedInventoryItems.length) return;
    this.inventoryBusy = true; this.inventoryError = '';
    try {
      const response = await firstValueFrom(this.service.sendInventory(this.collectionId, this.inventoryReview.token, this.reviewedInventoryItems.map(item => item.variant_id)).pipe(takeUntil(this.destroy$)));
      this.inventoryEditor?.nativeElement.close(); this.inventoryReview = null; this.reviewedInventoryIds.clear();
      this.notice = `${response.data.message} ${response.data.sent_variants} variantes · ${response.data.sent_units} unidades.`;
    } catch (error) { if (!this.destroyed) this.inventoryError = this.message(error); }
    finally { this.inventoryBusy = false; }
  }
  closeInventoryReview(event?: Event): void {
    if (this.inventoryBusy) { event?.preventDefault(); return; }
    this.inventoryEditor?.nativeElement.close(); this.inventoryReview = null; this.reviewedInventoryIds.clear(); this.inventoryError = '';
  }
  collectionId: number | null = null;
  view = 'dashboard';
  readonly tabs = [{ id: 'dashboard', name: 'Dashboard' }, { id: 'processes', name: 'Manufacturas' },
    { id: 'photo-sessions', name: 'Sesiones fotográficas' }, { id: 'purchases', name: 'Resumen de gastos' }, { id: 'sales', name: 'Ventas' }];
  get activeTab(): string { return this.view === 'products' ? 'processes' : this.view; }
  manufactureTab: 'orders' | 'productions' = 'orders';
  readonly manufactureTabs = [{ id: 'orders' as const, kind: 'order', name: 'Órdenes de compra', icon: 'fa-clipboard-list' },
    { id: 'productions' as const, kind: 'production', name: 'Producciones', icon: 'fa-industry' }];
  get selectedManufactures(): CollectionProcess[] { return this.manufacturing.filter(process => process.kind === (this.manufactureTab === 'orders' ? 'order' : 'production')); }
  get manufactureExpenseTotals(): { planned: number; realized: number } {
    const totals = this.selectedManufactures.reduce((sum, process) => ({
      planned: sum.planned + Math.round(this.processPlannedExpense(process) * 100),
      realized: sum.realized + Math.round(Number(process.realized_expense ?? process.purchases_amount ?? 0) * 100),
    }), { planned: 0, realized: 0 });
    return { planned: totals.planned / 100, realized: totals.realized / 100 };
  }
  manufacturingCount(kind: string): number { return this.manufacturing.filter(process => process.kind === kind).length; }
  selectManufacture(tab: 'orders' | 'productions'): void {
    this.manufactureTab = tab; this.clearProcessSearch(); this.purchaseProcess = null; this.navigate('processes');
  }
  get photoSessions(): CollectionProcess[] { return this.processes.filter(process => process.kind === 'photo_session'); }
  get visibleProcesses(): CollectionProcess[] { return this.view === 'photo-sessions' ? this.photoSessions : this.selectedManufactures; }
  get processSectionTitle(): string { return this.view === 'photo-sessions' ? 'Sesiones fotográficas' : 'Manufacturas'; }
  processView(process: CollectionProcess): string { return process.kind === 'photo_session' ? 'photo-sessions' : process.kind === 'order' ? 'orders' : 'productions'; }
  processViewForId(id: number): string {
    const process = this.processes.find(item => item.id === id);
    return process ? this.processView(process) : 'processes';
  }
  readonly statuses: Record<string, string> = { planning: 'Planificación', planned: 'Programado', pending: 'Pendiente', in_progress: 'En curso', commercializing: 'Comercialización', completed: 'Terminado', closed: 'Cerrado', archived: 'Archivado', editing: 'Edición', cancelled: 'Cancelado' };
  readonly tabIcons: Record<string, string> = { dashboard: 'fa-chart-pie', collections: 'fa-layer-group', processes: 'fa-industry', 'photo-sessions': 'fa-camera', products: 'fa-box', purchases: 'fa-cart-shopping', sales: 'fa-receipt', results: 'fa-chart-line' };
  readonly dialogIcons: Record<string, string> = { collection: 'fa-layer-group', process: 'fa-list-check', sale: 'fa-receipt', receipt: 'fa-money-bill-transfer' };
  readonly kinds: Record<string, string> = { production: 'Producción', order: 'Orden de manufactura', photo_session: 'Sesión fotográfica', other: 'Otro proceso' };
  readonly processIcons: Record<string, string> = { production: 'fa-industry', order: 'fa-clipboard-list', photo_session: 'fa-camera', other: 'fa-gears' };
  readonly today = todayInLima();
  collections: CollectionRecord[] = [];
  workspace: CollectionWorkspace | null = null;
  readonly expenseGroups = [
    { kind: 'production', label: 'Gastos de producción', icon: 'fa-industry' },
    { kind: 'order', label: 'Gastos de órdenes de compra', icon: 'fa-clipboard-list' },
    { kind: 'photo_session', label: 'Gastos de sesiones fotográficas', icon: 'fa-camera' },
  ];
  get groupedExpenseTotals(): Record<string, number> {
    return Object.fromEntries(this.expenseGroups.map(group => [group.kind + ':total',
      (this.workspace?.processes || []).filter(process => (process.manufacture_type || process.kind) === group.kind)
        .reduce((cents, process) => cents + Math.round(Number(process.realized_expense ?? process.purchases_amount ?? 0) * 100), 0) / 100]));
  }
  get groupedPlannedExpenses(): Record<string, number> {
    return Object.fromEntries(this.expenseGroups.map(group => {
      const processes = this.processes.filter(process => (process.manufacture_type || process.kind) === group.kind);
      return [group.kind + ':total', processes.reduce((cents, process) => cents + Math.round(this.processPlannedExpense(process) * 100), 0) / 100];
    }));
  }
  processPlannedExpense(process: CollectionProcess): number { return Math.max(Number(process.planned_expense || 0), Number(process.realized_expense ?? process.purchases_amount ?? 0)); }
  get sortedPurchases(): any[] {
    return [...(this.workspace?.purchases || [])].sort((a, b) =>
      this.purchaseTimestamp(b.purchase_start || b.created_at) - this.purchaseTimestamp(a.purchase_start || a.created_at)
      || this.purchaseTimestamp(b.created_at) - this.purchaseTimestamp(a.created_at)
      || Number(String(b.id).replace(/^payment-/, '')) - Number(String(a.id).replace(/^payment-/, '')));
  }
  private purchaseTimestamp(value: string | null | undefined): number {
    if (!value) return 0;
    const timestamp = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T00:00:00-05:00' : value);
    return Number.isFinite(timestamp) ? timestamp : 0;
  }
  get recoveryProgress(): number {
    return Math.min(100, Math.max(0, this.workspace?.overview.recovery_percent ?? 0));
  }
  page = 1; lastPage = 1; total = 0; search = ''; status = '';
  loading = true; saving = false; optionsLoading = false; error = ''; formError = ''; notice = '';
  formKind = ''; draft: any = {}; options: any[] = []; optionSearch = '';
  selectedSourceIds = new Set<number>();
  get addingExisting(): boolean { return this.formKind === 'process' && !this.draft.id && this.draft.mode === 'existing' && this.draft.kind !== 'other'; }
  get filteredProcessOptions(): any[] {
    const search = this.optionSearch.trim().toLocaleLowerCase();
    return this.options.filter(item => !search || `${item.id} ${item.name}`.toLocaleLowerCase().includes(search));
  }
  get allVisibleProcessesSelected(): boolean { return this.filteredProcessOptions.length > 0 && this.filteredProcessOptions.every(item => this.selectedSourceIds.has(item.id)); }
  toggleProcess(id: number): void { this.selectedSourceIds.has(id) ? this.selectedSourceIds.delete(id) : this.selectedSourceIds.add(id); }
  toggleVisibleProcesses(): void {
    const remove = this.allVisibleProcessesSelected;
    for (const item of this.filteredProcessOptions) remove ? this.selectedSourceIds.delete(item.id) : this.selectedSourceIds.add(item.id);
  }
  responsibles: { id: number; name: string }[] = [];
  purchaseProcess: CollectionProcess | null = null;
  productSearch = '';
  mobileProductSearchOpen = false;
  mobileInventoryOpen = false;
  productShopifyLink(product: { manufacture_variants?: CollectionManufactureVariant[] }): { state: string; label: string; detail: string } {
    const variants = new Map((product.manufacture_variants ?? []).map(line => [line.variant_id, line]));
    const linked = [...variants.values()].filter(line => /^(?:gid:\/\/shopify\/ProductVariant\/)?\d+$/.test(line.shopify_variant_id ?? '')).length;
    const total = variants.size;
    return {
      state: linked === 0 ? 'unlinked' : linked === total ? 'linked' : 'partial',
      label: linked === 0 ? 'Sin enlace a Shopify' : linked === total ? 'Enlazado a Shopify' : 'Enlace parcial a Shopify',
      detail: `${linked} de ${total} variantes de la colección con vínculo guardado en el ERP.`,
    };
  }
  readonly inventoryPercentages = [20, 30, 40, 50, 60, 70, 80, 90, 100];
  inventoryPercentage = 100;
  selectedInventoryVariantIds = new Set<number>();
  get selectedInventoryPreview(): { variant_id: number; sku: string | null; planned_units: number; export_units: number }[] {
    const variants = new Map<number, { variant_id: number; sku: string | null; planned_units: number; export_units: number }>();
    for (const product of this.workspace?.products ?? []) {
      for (const line of (product.manufacture_variants ?? []) as CollectionManufactureVariant[]) {
        if (!this.selectedInventoryVariantIds.has(line.variant_id)) continue;
        const variant = variants.get(line.variant_id) ?? { variant_id: line.variant_id, sku: line.sku, planned_units: 0, export_units: 0 };
        variant.planned_units += Math.max(0, Math.floor(Number(line.quantity) || 0));
        variants.set(line.variant_id, variant);
      }
    }
    const percentage = this.inventoryPercentages.includes(Number(this.inventoryPercentage)) ? Number(this.inventoryPercentage) : 100;
    return [...variants.values()].map(variant => ({ ...variant, export_units: Math.floor(variant.planned_units * percentage / 100) }));
  }
  get selectedPlannedUnits(): number { return this.selectedInventoryPreview.reduce((sum, variant) => sum + variant.planned_units, 0); }
  get selectedExportUnits(): number { return this.selectedInventoryPreview.reduce((sum, variant) => sum + variant.export_units, 0); }
  productVariantIds(products: any[]): number[] {
    return [...new Set<number>(products.flatMap(product => (product.manufacture_variants ?? []).map((line: CollectionManufactureVariant) => line.variant_id)))];
  }
  get selectedInventoryProducts(): number {
    return (this.workspace?.products ?? []).filter(product => this.productVariantIds([product]).some(id => this.selectedInventoryVariantIds.has(id))).length;
  }
  allInventorySelected(products: any[]): boolean {
    const ids = this.productVariantIds(products);
    return ids.length > 0 && ids.every(id => this.selectedInventoryVariantIds.has(id));
  }
  someInventorySelected(products: any[]): boolean {
    const ids = this.productVariantIds(products);
    return ids.some(id => this.selectedInventoryVariantIds.has(id)) && !ids.every(id => this.selectedInventoryVariantIds.has(id));
  }
  toggleInventoryProducts(products: any[]): void {
    const remove = this.allInventorySelected(products);
    for (const id of this.productVariantIds(products)) remove ? this.selectedInventoryVariantIds.delete(id) : this.selectedInventoryVariantIds.add(id);
  }
  toggleInventoryVariant(id: number): void {
    this.selectedInventoryVariantIds.has(id) ? this.selectedInventoryVariantIds.delete(id) : this.selectedInventoryVariantIds.add(id);
  }
  highlightedSkuRows = new Set<number>();
  private skuHighlightTimer?: ReturnType<typeof setTimeout>;
  productSearchChanged(value: string): void {
    this.productSearch = value;
    clearTimeout(this.skuHighlightTimer);
    this.highlightedSkuRows.clear();
    const sku = value.trim().toLocaleLowerCase();
    if (!sku) return;
    this.skuHighlightTimer = setTimeout(() => {
      this.highlightedSkuRows = new Set(this.filteredProducts.flatMap(product => (product.manufacture_variants ?? [])
        .filter((line: CollectionManufactureVariant) => line.sku?.toLocaleLowerCase().includes(sku))
        .map((line: CollectionManufactureVariant) => line.id)));
      this.skuHighlightTimer = setTimeout(() => this.highlightedSkuRows.clear(), 2200);
    }, 180);
  }
  get totalProductVariants(): number {
    return new Set((this.workspace?.products ?? []).flatMap(product => (product.manufacture_variants ?? []).map((line: CollectionManufactureVariant) => line.variant_id))).size;
  }
  get filteredProducts(): any[] {
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
    const terms = normalize(this.productSearch).trim().split(/\s+/).filter(Boolean);
    return (this.workspace?.products ?? []).filter(product => {
      const text = normalize([product.name, ...(product.manufacture_variants ?? []).flatMap((line: CollectionManufactureVariant) => [line.name, line.sku ?? ''])].join(' '));
      return terms.every(term => text.includes(term));
    });
  }

  get path(): string[] { return ['/', this.base.store ?? '', 'dashboard', 'collections']; }
  get processes(): CollectionProcess[] { return this.workspace?.processes ?? []; }
  processSearch = '';
  hoveredProcessId: number | null = null;
  processSearchTerm = '';
  searchProcesses(): void { this.processSearchTerm = this.processSearch.trim(); }
  clearProcessSearch(): void { this.processSearch = ''; this.processSearchTerm = ''; this.hoveredProcessId = null; }
  get filteredProcesses(): CollectionProcess[] {
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
    const terms = normalize(this.processSearchTerm).trim().split(/\s+/).filter(Boolean);
    return this.visibleProcesses.filter(process => {
      const text = normalize([process.name, `#${process.id}`, process.source_id == null ? '' : `#${process.source_id}`,
        this.kinds[process.kind] ?? process.kind, process.responsible?.name ?? 'Sin asignar',
        this.statuses[process.status] ?? process.status].join(' '));
      return terms.every(term => text.includes(term));
    });
  }
  get manufacturing(): CollectionProcess[] { return this.processes.filter(p => p.source_type === 'manufacture' && ['production', 'order'].includes(p.kind)); }
  get selectedOrder(): any { return this.options.find(o => o.id === Number(this.draft.order_id)); }
  get orderLines(): any[] { return this.selectedOrder?.lines ?? []; }
  get upcoming(): { name: string; date: string; view: string; overdue: boolean }[] {
    return [
      ...this.processes.filter(p => p.due_on && !['completed', 'cancelled', 'archived'].includes(p.status))
        .map(p => ({ name: p.name, date: p.due_on!, view: this.processView(p), overdue: p.due_on! < this.today })),
      ...(this.workspace?.collection.launch_on ? [{ name: 'Lanzamiento · ' + this.workspace.collection.name,
        date: this.workspace.collection.launch_on, view: 'dashboard', overdue: this.workspace.collection.launch_on < this.today }] : []),
    ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  }
  get dialogTitle(): string {
    return ({ collection: this.draft.id ? 'Editar colección' : 'Nueva colección',
      process: this.draft.id ? 'Organizar proceso' : this.draft.kind === 'photo_session' ? 'Añadir sesión fotográfica' : 'Añadir manufactura', sale: 'Atribuir una venta', receipt: 'Registrar cobro o devolución' } as Record<string, string>)[this.formKind] ?? '';
  }
  ngOnInit(): void {
    combineLatest([this.route.paramMap, this.route.queryParamMap]).pipe(takeUntil(this.destroy$)).subscribe(([params, query]) => {
      const collectionId = params.has('collection_id') ? Number(params.get('collection_id')) : null;
      const changedCollection = !this.routeInitialized || this.collectionId !== collectionId;
      this.routeInitialized = true;
      this.collectionId = collectionId;
      const previousView = this.view;
      const previousManufactureTab = this.manufactureTab;
      this.manufactureTab = query.get('manufacture') === 'productions' ? 'productions' : 'orders';
      this.view = this.tabs.some(t => t.id === query.get('view')) || query.get('view') === 'products' ? query.get('view')! : 'dashboard';
      if (previousView !== this.view || previousManufactureTab !== this.manufactureTab) this.clearProcessSearch();
      if (!changedCollection && this.workspace && this.view === 'products' && !this.manufacturing.length) this.view = 'processes';
      this.purchaseProcess = null;
      if (changedCollection) { this.clearProcessSearch(); this.productSearchChanged(''); this.selectedInventoryVariantIds.clear(); this.inventoryPercentage = 100; void this.load(); }
      else if (this.collectionId && this.view === 'purchases' && previousView !== 'purchases') { void this.load(); }
    });
  }
  async load(): Promise<void> {
    const version = ++this.version;
    this.loading = true; this.error = '';
    try {
      if (this.collectionId) {
        const response = await firstValueFrom(this.service.workspace(this.collectionId).pipe(takeUntil(this.destroy$)));
        if (version === this.version) {
          this.workspace = response.data;
          if (this.view === 'products' && !this.manufacturing.length) { this.view = 'processes'; this.navigate('processes'); }
          const available = new Set(this.productVariantIds(response.data.products));
          this.selectedInventoryVariantIds = new Set([...this.selectedInventoryVariantIds].filter(id => available.has(id)));
        }
      } else {
        const response = await firstValueFrom(this.service.list(this.page, this.search, this.status).pipe(takeUntil(this.destroy$)));
        if (version === this.version) { this.collections = response.data; this.lastPage = response.last_page; this.total = response.total; }
      }
    } catch (error) { if (!this.destroyed && version === this.version) this.error = this.message(error); }
    finally { if (version === this.version) this.loading = false; }
  }
  navigate(view: string, collection: number | null = this.collectionId): void {
    if (view === 'orders' || view === 'productions') { this.manufactureTab = view; view = 'processes'; }
    if (view === 'products' && collection === this.collectionId && !this.manufacturing.length) return;
    const queryParams = view === 'processes' || view === 'products' ? { view, manufacture: this.manufactureTab } : { view };
    if (collection && collection !== this.collectionId) { void this.router.navigate([...this.path, String(collection)], { queryParams }); return; }
    void this.router.navigate([], { relativeTo: this.route, queryParams });
  }
  async open(kind: string, value?: any): Promise<void> {
    if (this.saving) return;
    this.formKind = kind; this.formError = ''; this.options = []; this.optionSearch = ''; ++this.optionVersion; this.optionsLoading = false;
    this.selectedSourceIds.clear();
    const collection = this.collectionId ?? this.workspace?.collection.id ?? null;
    this.draft = kind === 'collection' ? { status: 'planning', name: '', description: '', starts_on: '', ends_on: '', launch_on: '', ...value }
      : kind === 'process' ? { collection_id: collection, kind: this.view === 'photo-sessions' ? 'photo_session' : this.view === 'processes' && this.manufactureTab === 'orders' ? 'order' : 'production', mode: 'new', source_id: null, name: '', status: 'pending', starts_on: '', due_on: '', notes: '', responsible_id: null, ...value }
      : kind === 'sale' ? { process_id: this.manufacturing[0]?.id ?? null, order_id: null, line_key: '', quantity: 1 }
      : { sale_id: value.id, direction: 'in', amount: '', date: this.today, reference: '', notes: '', sale_amount: value.amount, collected: value.collected };
    if (kind === 'process' && value) this.draft.status = ['pending', 'in_progress', 'completed', 'cancelled'].includes(value.status) ? value.status : 'pending';
    this.editor?.nativeElement.showModal();
    if (kind === 'process') {
      try { this.responsibles = (await firstValueFrom(this.service.options('responsible').pipe(takeUntil(this.destroy$)))).data; }
      catch (error) { if (!this.destroyed) this.formError = this.message(error); }
    }
    if (kind === 'sale') await this.loadOptions();
  }
  close(event?: Event): void { if (this.saving) { event?.preventDefault(); return; } this.editor?.nativeElement.close(); }
  async loadOptions(): Promise<void> {
    const version = ++this.optionVersion;
    this.optionsLoading = true;
    const kind = this.formKind === 'sale' ? 'order_sale' : this.draft.kind;
    try {
      const response = await firstValueFrom(this.service.options(kind, this.formKind === 'sale' ? this.optionSearch : '').pipe(takeUntil(this.destroy$)));
      if (version === this.optionVersion) { this.options = response.data; this.formError = ''; }
    } catch (error) { if (!this.destroyed && version === this.optionVersion) this.formError = this.message(error); }
    finally { if (version === this.optionVersion) this.optionsLoading = false; }
  }
  processModeChanged(): void {
    if (this.draft.mode === 'existing' && ['production', 'order'].includes(this.draft.kind)) this.draft.kind = 'manufacture';
    if (this.draft.mode === 'new' && this.draft.kind === 'manufacture') this.draft.kind = 'production';
    this.processKindChanged();
  }
  processKindChanged(): void {
    ++this.optionVersion; this.optionsLoading = false;
    this.draft.source_id = null; this.options = []; this.optionSearch = ''; this.selectedSourceIds.clear();
    if (this.draft.kind === 'other') this.draft.mode = 'new'; else if (this.draft.mode === 'existing') void this.loadOptions();
  }
  async save(): Promise<void> {
    if (this.saving || this.optionsLoading) return;
    if (this.addingExisting && (!this.selectedSourceIds.size || this.selectedSourceIds.size > 200)) { this.formError = 'Selecciona entre 1 y 200 procesos.'; return; }
    this.saving = true; this.formError = '';
    const data = { ...this.draft };
    for (const key of ['starts_on', 'ends_on', 'due_on', 'launch_on']) if (data[key] === '') data[key] = null;
    try {
      if (this.formKind === 'collection' && !data.id) {
        const response = await firstValueFrom(this.service.createCollection(data).pipe(takeUntil(this.destroy$)));
        this.editor?.nativeElement.close();
        await this.router.navigate([...this.path, String(response.data.id)]); return;
      }
      const id = this.collectionId!;
      const request = this.formKind === 'collection' ? this.service.saveCollection(id, data)
        : this.addingExisting ? this.service.attachProcesses(id, {
          sources: this.options.filter(item => this.selectedSourceIds.has(item.id)).map(item => ({ source_id: item.id, kind: item.type || data.kind })),
          responsible_id: data.responsible_id, starts_on: data.starts_on, due_on: data.due_on, notes: data.notes,
        })
        : this.formKind === 'process' ? this.service.process(id, { ...data, source_id: data.mode === 'existing' ? data.source_id : null }, data.id)
        : this.formKind === 'sale' ? this.service.sale(id, data)
        : this.service.receipt(id, data.sale_id, data);
      await firstValueFrom(request.pipe(takeUntil(this.destroy$)));
      this.editor?.nativeElement.close(); this.notice = 'Cambios guardados.'; this.purchaseProcess = null;
      if (this.formKind === 'process') {
        if (data.kind === 'order' || data.kind === 'production') this.manufactureTab = data.kind === 'order' ? 'orders' : 'productions';
        this.view = data.kind === 'photo_session' ? 'photo-sessions' : 'processes';
        this.navigate(this.view);
      }
      await this.load();
    } catch (error) { if (!this.destroyed) this.formError = this.message(error); }
    finally { this.saving = false; }
  }
  async detach(process: CollectionProcess): Promise<void> {
    if (this.saving || !confirm(`¿Desvincular «${process.name}»? Su registro original y sus compras se conservarán.`)) return;
    await this.mutate(this.service.detach(this.collectionId!, process.id));
  }
  async removeSale(sale: any): Promise<void> {
    if (this.saving || !confirm('¿Retirar esta atribución? La venta original se conservará.')) return;
    await this.mutate(this.service.removeSale(this.collectionId!, sale.id));
  }
  private async mutate(request: ReturnType<CollectionService['detach']>): Promise<void> {
    this.saving = true; this.error = '';
    try { await firstValueFrom(request.pipe(takeUntil(this.destroy$))); await this.load(); }
    catch (error) { if (!this.destroyed) this.error = this.message(error); }
    finally { this.saving = false; }
  }
  originLink(process: CollectionProcess): string[] {
    return ['/', this.base.store ?? '', 'dashboard', ...(process.source_type === 'photo_session' ? ['photo-sessions', String(process.source_id)] : ['manufactures', process.kind === 'production' ? 'productions' : 'orders', String(process.source_id)])];
  }
  productLink(id: number): string[] { return ['/', this.base.store ?? '', 'dashboard', 'products', String(id)]; }
  productSources(lines: CollectionManufactureVariant[] = []): CollectionManufactureVariant[] {
    return lines.filter((line, index) => lines.findIndex(source => source.source_id === line.source_id) === index);
  }
  manufactureVariantLink(line: CollectionManufactureVariant): string[] {
    return ['/', this.base.store ?? '', 'dashboard', 'manufactures', line.source_type === 'production' ? 'productions' : 'orders', String(line.source_id), ...(line.source_type === 'order' ? ['variants'] : ['purchases'])];
  }
  collectionLink(id: number): string[] { return [...this.path, String(id)]; }
  filterList(): void { this.page = 1; void this.load(); }
  changePage(delta: number): void { this.page += delta; void this.load(); }
  async refreshPurchases(): Promise<void> { const id = this.purchaseProcess?.id; await this.load(); this.purchaseProcess = this.processes.find(p => p.id === id) ?? null; }
  chartPoints(field: 'paid' | 'collected'): string {
    const rows = this.workspace?.timeline ?? [];
    const max = Math.max(1, ...rows.flatMap(row => [row.paid, row.collected]));
    return rows.map((row, index) => `${20 + index * 560 / Math.max(1, rows.length - 1)},${180 - row[field] * 150 / max}`).join(' ');
  }
  private message(error: any): string {
    return error?.error?.errors ? Object.values(error.error.errors).flat().join(' ') : error?.error?.message || 'No se pudo completar la solicitud. Intenta nuevamente.';
  }
  ngOnDestroy(): void { clearTimeout(this.skuHighlightTimer); this.destroyed = true; this.destroy$.next(); this.destroy$.complete(); this.editor?.nativeElement.close(); this.inventoryEditor?.nativeElement.close(); }
}
