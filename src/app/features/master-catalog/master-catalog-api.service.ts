import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BeFeatureApiService } from '../../core/infrastructure/be-api/be-feature-api.service';
import { BackendPage } from '../../core/infrastructure/be-api/be-feature.models';
import { BookRaw } from '../catalog/book/models/book-item.model';
import { MasterBook, MasterBookCreate, MasterBookPatch } from './master-catalog.models';

@Injectable({ providedIn: 'root' })
export class MasterCatalogApiService {
  private readonly api = inject(BeFeatureApiService);
  private readonly path = '/api/v1/master-catalog';

  list(page: number, pageSize: number, search: string, subject: string): Promise<BackendPage<MasterBook>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search) params = params.set('search', search);
    if (subject) params = params.set('subject', subject);
    return this.api.request('GET', this.path, null, params);
  }

  byIsbn(isbn: string): Promise<MasterBook> {
    return this.api.request('GET', `${this.path}/isbn/${encodeURIComponent(isbn)}`);
  }

  copy(id: string): Promise<BookRaw> {
    return this.api.request('POST', `${this.path}/${encodeURIComponent(id)}/add-to-catalog`);
  }

  create(book: MasterBookCreate): Promise<MasterBook> {
    return this.api.request('POST', this.path, book);
  }

  update(id: string, patch: MasterBookPatch): Promise<MasterBook> {
    return this.api.request('PATCH', `${this.path}/${encodeURIComponent(id)}`, patch);
  }
}
