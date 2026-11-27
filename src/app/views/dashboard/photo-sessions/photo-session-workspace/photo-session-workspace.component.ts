import { PhotoExpenseSummaryComponent } from '../expenses/photo-expense-summary.component';
import { PhotoGeneralExpensesComponent } from '../expenses/photo-general-expenses.component';
import { combineLatest, filter, startWith } from 'rxjs';
﻿import { Component, ElementRef, EventEmitter, Input, Output, inject } from '@angular/core';
import { PhotoAssignedContact, PhotoSession, PhotoSessionOptions } from '../photo-session.model';
import { CurrencyPipe } from '@angular/common';
import { PhotoExpenseTarget } from '../expenses/photo-expense.model';
import { PhotoExpenseDialogComponent } from '../expenses/photo-expense-dialog.component';
import { PhotoSessionTaskIndexComponent } from '../tasks/photo-session-task-index/photo-session-task-index.component';
import { PhotoTaskSummary } from '../tasks/photo-session-task.model';
import { PhotoSessionDashboardComponent } from '../photo-session-dashboard/photo-session-dashboard.component';
import { PHOTO_SESSION_SECTIONS, PhotoSessionSection, photoSessionSectionCount } from '../photo-session-workspace.model';
import { PhotoSessionAssignmentIndexComponent, PhotoAssignmentChange } from '../photo-session-assignment-index/photo-session-assignment-index.component';
import type { PhotoRelatedKind } from '../shared/photo-related-create-dialog/photo-related-create-dialog.component';
import { ActivatedRoute, Router, NavigationEnd } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';

@Component({ selector: 'app-photo-session-workspace', imports: [PhotoExpenseSummaryComponent, PhotoGeneralExpensesComponent, CurrencyPipe, PhotoExpenseDialogComponent, PhotoSessionDashboardComponent, PhotoSessionTaskIndexComponent, PhotoSessionAssignmentIndexComponent],
  templateUrl: './photo-session-workspace.component.html', styleUrls: ['../photo-session.scss', './photo-session-workspace.component.scss'],
})
export class PhotoSessionWorkspaceComponent {
  @Input({ required: true }) session!: PhotoSession;
  @Input() options: PhotoSessionOptions | null = null;
  @Input() saving = false;
  @Input() editing = false;
  @Input() assetCount: number | null = null;
  @Input() urlNavigation = false;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly sectionUrls: Record<PhotoSessionSection, string> = {
    session: 'resumen', tasks: 'tareas', photographers: 'fotografos', models: 'modelos', locations: 'locaciones', general: 'gastos-generales', library: 'biblioteca',
  };
  ngOnInit(): void {
    if (!this.urlNavigation || !this.route.queryParamMap) return;
    combineLatest([this.route.queryParamMap, this.router.events.pipe(filter(event => event instanceof NavigationEnd), startWith(null))]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(([params]) => {
      const requested = this.route.snapshot?.firstChild?.url?.[0]?.path || params.get('seccion') || params.get('view');
      this.activeSection = this.sections.find(section => this.sectionUrls[section.key] === requested || section.key === requested)?.key || 'session';
    });
  }
  @Output() changeAssignment = new EventEmitter<PhotoAssignmentChange>();
  @Output() createRelated = new EventEmitter<PhotoRelatedKind>();
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  readonly sections = PHOTO_SESSION_SECTIONS;
  activeSection: PhotoSessionSection = 'session';
  expenseTarget: PhotoExpenseTarget | null = null;
  get totalPaid(): number { return Object.values(this.session.expense_totals || {}).reduce((sum, total) => sum + Number(total), 0); }
  get totalPurchases(): number { return Object.values(this.session.purchase_totals || {}).reduce((sum, total) => sum + Number(total), 0); }
  paymentSaved(event: { target: PhotoExpenseTarget; total: number; cost: number }): void {
    this.session.expense_totals = { ...this.session.expense_totals, [event.target.kind + ':' + event.target.id]: event.total };
    this.session.purchase_totals = { ...this.session.purchase_totals, [event.target.kind + ':' + event.target.id]: event.cost };
  }
  taskSummary: PhotoTaskSummary | null = null;
  taskState = { loading: true, error: '' };
  get photographers(): PhotoAssignedContact[] { return this.session.photographers || (this.session.photographer_contact ? [this.session.photographer_contact] : []); }
  count(section: PhotoSessionSection): number { return photoSessionSectionCount(section, this.session, this.taskSummary, this.assetCount); }
  goTo(section: PhotoSessionSection): void {
    this.activeSection = section;
    if (this.urlNavigation && this.session?.id && this.route.queryParamMap) {
      void this.router.navigate([this.sectionUrls[section]], { relativeTo: this.route, queryParams: { seccion: null, view: null }, queryParamsHandling: 'merge' });
    }
  }
  navigateTabs(event: KeyboardEvent): void {
    const current = this.sections.findIndex(section => section.key === this.activeSection);
    let next: number;
    switch (event.key) {
      case 'ArrowRight': next = (current + 1) % this.sections.length; break;
      case 'ArrowLeft': next = (current - 1 + this.sections.length) % this.sections.length; break;
      case 'Home': next = 0; break;
      case 'End': next = this.sections.length - 1; break;
      default: return;
    }
    event.preventDefault();
    this.goTo(this.sections[next].key);
    this.host.nativeElement.querySelector<HTMLButtonElement>('#session-nav-' + this.activeSection)?.focus();
  }
}
