import { PhotoSectionPurchasesComponent } from '../expenses/photo-section-purchases.component';
import { PhotoLocationService } from '../locations/photo-location.service';
import { PhotoLocationCreateComponent } from '../locations/photo-location-create/photo-location-create.component';
import { PhotoLocationPayload } from '../locations/photo-location.model';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CurrencyPipe, NgTemplateOutlet } from '@angular/common';
import { PhotoExpenseTarget } from '../expenses/photo-expense.model';
import { RouterLink } from '@angular/router';
import { BaseService } from '../../../base.service';
import { ImagePreviewComponent } from '../../../shared/components/image-preview/image-preview.component';
import { PhotoAssignedContact } from '../photo-session.model';
import { PhotoLocation } from '../locations/photo-location.model';
import type { PhotoRelatedKind } from '../shared/photo-related-create-dialog/photo-related-create-dialog.component';
import { PhotoDialogComponent } from '../shared/photo-dialog/photo-dialog.component';
import { PhotoContactEditComponent } from '../contacts/photo-contact-edit/photo-contact-edit.component';
import { PhotoContactService } from '../contacts/photo-contact.service';
import { PhotoContact, PhotoContactPayload } from '../contacts/photo-contact.model';
import { photoSessionError } from '../photo-session.model';
import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';

export interface PhotoAssignmentChange { kind: PhotoRelatedKind; ids: number[]; mode: 'attach' | 'detach'; }

@Component({ selector: 'app-photo-session-assignment-index', imports: [PhotoSectionPurchasesComponent, DatePipe, PhotoLocationCreateComponent, PhotoContactEditComponent, NgbDropdownModule, CurrencyPipe, NgTemplateOutlet, RouterLink, ImagePreviewComponent, PhotoDialogComponent],
  templateUrl: './photo-session-assignment-index.component.html',
  styleUrls: ['../photo-session.scss', './photo-session-assignment-index.component.scss'],
})
export class PhotoSessionAssignmentIndexComponent {
  @Input({ required: true }) kind!: PhotoRelatedKind;
  @Input() contacts: PhotoAssignedContact[] = [];
  @Input() locations: PhotoLocation[] = [];
  @Input() saving = false;
  @Input() sessionId = 0;
  totalDialog = false;
  get purchaseNames(): Record<number, string> { return Object.fromEntries((this.kind === 'location' ? this.locations : this.contacts).map(record => [record.id, record.name])); }
  openTotal(): void { if (this.sessionId) this.totalDialog = true; }
  closeTotal(): void { this.totalDialog = false; }
  openListedPurchase(target: PhotoExpenseTarget): void { this.closeTotal(); this.registerPayment.emit(target); }
  @Input() expenseTotals: Record<string, number> = {};
  @Input() purchaseTotals: Record<string, number> = {};
  @Output() registerPayment = new EventEmitter<PhotoExpenseTarget>();
  @Output() changeAssignment = new EventEmitter<PhotoAssignmentChange>();
  @Output() createRelated = new EventEmitter<PhotoRelatedKind>();
  readonly base = inject(BaseService);
  private readonly locationApi = inject(PhotoLocationService);
  editingLocation: PhotoLocation | null = null;
  private readonly contactApi = inject(PhotoContactService);
  private readonly destroyRef = inject(DestroyRef);
  editingId: number | null = null;
  editingContact: PhotoContact | null = null;
  editLoading = false; editSaving = false; editError = '';
  private editVersion = 0;
  editRecord(id: number): void {
    if (this.saving || this.editSaving) return;
    const version = ++this.editVersion;
    this.editingId = id; this.editingContact = null; this.editingLocation = null; this.editLoading = true; this.editError = '';
    if (this.kind === 'location') {
      this.locationApi.show(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => { if (version === this.editVersion) { this.editingLocation = response.data; this.editLoading = false; } },
        error: error => { if (version === this.editVersion) { this.editError = photoSessionError(error); this.editLoading = false; } },
      });
      return;
    }
    this.contactApi.show(id, this.kind).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => { if (version === this.editVersion) { this.editingContact = response.data; this.editLoading = false; } },
      error: error => { if (version === this.editVersion) { this.editError = photoSessionError(error); this.editLoading = false; } },
    });
  }
  closeEdit(): void {
    if (this.editSaving) return;
    this.editVersion++; this.editingId = null; this.editingContact = null; this.editingLocation = null;
  }
  saveContact(payload: PhotoContactPayload): void {
    if (this.editSaving || !this.editingContact || this.kind === 'location') return;
    this.editSaving = true; this.editError = '';
    this.contactApi.saveChanges(this.editingContact.id, { ...payload, kind: this.kind }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        const record = this.contacts.find(contact => contact.id === response.data.id);
        if (record) Object.assign(record, response.data);
        this.editSaving = false; this.closeEdit();
      }, error: error => { this.editSaving = false; this.editError = photoSessionError(error); },
    });
  }
  saveLocation(payload: PhotoLocationPayload): void {
    if (this.editSaving || !this.editingLocation) return;
    this.editSaving = true; this.editError = '';
    this.locationApi.saveChanges(this.editingLocation.id, payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => { const record = this.locations.find(location => location.id === response.data.id); if (record) Object.assign(record, response.data); this.editSaving = false; this.closeEdit(); },
      error: error => { this.editSaving = false; this.editError = photoSessionError(error); },
    });
  }
  pendingRemoval: { id: number; name: string; kind: PhotoRelatedKind } | null = null;
  get title() { return this.kind === 'location' ? 'Locaciones' : this.kind === 'model' ? 'Modelos' : 'Fotógrafos'; }
  get singular() { return this.kind === 'location' ? 'locación' : this.kind === 'model' ? 'modelo' : 'fotógrafo'; }
  get icon() { return this.kind === 'location' ? 'fa-location-dot' : this.kind === 'model' ? 'fa-user' : 'fa-camera'; }
  get path() { return this.kind === 'location' ? 'locations' : this.kind === 'model' ? 'models' : 'photographers'; }
  get assignedIds() { return this.kind === 'location' ? this.locations.map(item => item.id) : this.contacts.map(item => item.id); }
  get totalAssignedExpenses(): number {
    return Object.entries(this.purchaseTotals).filter(([key]) => key.startsWith(this.kind + ':')).reduce((cents, [, amount]) => cents + Math.round((Number(amount) || 0) * 100), 0) / 100;
  }
  remove(id: number): void {
    if (this.saving) return;
    const record = (this.kind === 'location' ? this.locations : this.contacts).find(item => item.id === id);
    if (record) this.pendingRemoval = { id, name: record.name, kind: this.kind };
  }
  confirmRemoval(): void {
    if (!this.pendingRemoval || this.saving) return;
    const { id, kind } = this.pendingRemoval;
    this.pendingRemoval = null;
    this.changeAssignment.emit({ kind, ids: [id], mode: 'detach' });
  }

  mapUrl(location: PhotoLocation): string | null {
    const address = location.address;
    if (address?.url_maps) {
      try {
        const url = new URL(address.url_maps);
        const isMaps = (['www.google.com', 'google.com'].includes(url.hostname) && url.pathname.startsWith('/maps'))
          || ['maps.google.com', 'maps.app.goo.gl'].includes(url.hostname)
          || (url.hostname === 'goo.gl' && url.pathname.startsWith('/maps/'));
        if (url.protocol === 'https:' && isMaps) return url.href;
      } catch { /* Fall back to the saved coordinates or address. */ }
    }
    const latitude = address?.latitud;
    const longitude = address?.longitud;
    let query: string;
    if (latitude != null && longitude != null && Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))
      && Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180) {
      query = `${latitude},${longitude}`;
    } else {
      const street = location.display_address || address?.primary;
      if (!street?.trim()) return null;
      query = [street, location.district_name || address?.district?.name, location.city_name || address?.city, 'Perú'].filter(Boolean).join(', ');
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }
}
