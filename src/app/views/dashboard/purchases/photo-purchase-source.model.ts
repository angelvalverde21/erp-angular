export interface PurchasePhotoSource {
  kind: 'photographer' | 'model' | 'location' | 'task' | 'general';
  id: number;
  name: string;
  recipient_name?: string | null;
}
