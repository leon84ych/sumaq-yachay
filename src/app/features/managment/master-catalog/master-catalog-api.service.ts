import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { MASTER_FILTERS, MasterQuery } from './master-catalog-query';
import { BeFeatureApiService } from '../../../core/infrastructure/be-api/be-feature-api.service';
import { BackendPage } from '../../../core/infrastructure/be-api/be-feature.models';
import { BookRaw } from '../../catalog/book/models/book-item.model';
import { MasterBook, MasterBookCreate, MasterBookPatch } from './master-catalog.models';

@Injectable({ providedIn: 'root' })
export class MasterCatalogApiService {
  private readonly api = inject(BeFeatureApiService);
  private readonly path = '/api/v1/master-catalog';

  /** Unsubscribing cancels the request. */
  list({ page, pageSize, filters }: MasterQuery): Observable<BackendPage<MasterBook>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    for (const key of MASTER_FILTERS) {
      const value = filters[key]?.trim();
      if (value) params = params.set(key, value);
    }
    return this.api.get$(this.path, params);
  }

  approve(id: string): Promise<MasterBook> {
    return this.api.request('PUT', `${this.path}/${encodeURIComponent(id)}/approval`);
  }

  removeApproval(id: string): Promise<MasterBook> {
    return this.api.request('DELETE', `${this.path}/${encodeURIComponent(id)}/approval`);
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
