import { inject, Injectable } from '@angular/core';
import { BookRepositoryInterface } from '../../../../core/infrastructure/book-repository-interface';
import { BOOK_API } from '../../../../core/infrastructure/persistence-api.port';
import {
  mapRole,
  mapStatus,
  parseResponseRole,
  parseResponseStatus,
  parseSyncStatus,
} from '../../../../core/infrastructure/persistence-mappers';

import { Response, PaginatedResponse } from '../../../domain/shared/model/domain-shared-model';

import { BookRaw, BookRawValues, BookRecord } from '../models/book-item.model';
import { BookInfo } from '../../book-detail/models/domain-sheet.model';
import { BookDriveMapper } from '../models/book-drive.mapper';

@Injectable({
  providedIn: 'root',
})
export class BookDriveRepository implements BookRepositoryInterface<BookRecord> {
  //convertir en clase abstracta para obligar el contrato contra las interfaces
  private api = inject(BOOK_API);
  private mapper = inject(BookDriveMapper);

  async getHealth(): Promise<string> {
    try {
      return await this.api.getHealth();
    } catch (error) {
      console.error('Failed to get health:', error);
      throw error;
    }
  }

  async getBooks(page: number, pageSize: number): Promise<Response<PaginatedResponse<BookRecord>>> {
    try {
      const bookResponse = await this.api.getBooks(page, pageSize);

      const data = bookResponse.data.rows.map((row: BookRaw) => this.mapper.toRecord(row));

      const response: Response<PaginatedResponse<BookRecord>> = {
        ...bookResponse,
        status: mapStatus(bookResponse.status),
        role: mapRole(bookResponse.role),
        data: {
          ...bookResponse.data,
          rows: data,
          domain: bookResponse.data.sheetName,
        },
      };
      return response;
    } catch (error) {
      console.error('Failed to load books:', error);
      throw error;
    }
  }

  async createItem(item: BookRecord): Promise<Response<BookRecord>> {
    try {
      //Must always sent a valid row and id for the book item
      const row = this.mapper.toRaw(item);
      const createResponse = await this.api.saveBook(item.id, item.row, row);
      const response: Response<BookRecord> = {
        ...createResponse,
        status: mapStatus(createResponse.status),
        role: mapRole(createResponse.role),
        data: {
          ...this.mapper.toRecord(createResponse.data),
          syncStatus: 'synced',
        },
      };
      return response;
    } catch (error) {
      console.error('Failed to save book item:', error);
      throw error;
    }
  }

  async updateItem(item: BookRecord): Promise<Response<BookRecord>> {
    return this.createItem(item);
  }

  async deleteItem(item: BookRecord): Promise<Response<string>> {
    try {
      const deleteResponse = await this.api.deleteBookItem(item.row, item.id);

      return {
        ...deleteResponse,
        status: mapStatus(deleteResponse.status),
        role: mapRole(deleteResponse.role),
      };
    } catch (error) {
      console.error('Failed to delete book item:', error);
      throw error;
    }
  }

  async getBookItem(id: string): Promise<BookRecord> {
    // Drive finds the catalog entry by id, so no row is needed.
    const response = await this.api.getBookItem(0, id);
    return this.mapper.toRecord(response.data);
  }

  /**
   * Retrieves the book info for the specified row.
   * @param row The row number of the book info to retrieve
   * @returns A promise that resolves to the book info response containing the book info data for the specified row
   */
  async getBookInfo(row: number): Promise<Response<BookInfo>> {
    const bookInfoResponse = await this.api.getBookInfo(row);

    if (
      !bookInfoResponse.data ||
      !bookInfoResponse.data.id ||
      !Array.isArray(bookInfoResponse.data.sheets)
    ) {
      throw new Error('Malformed GET_BOOK_INFO response: missing book or domain data.');
    }

    const bookInfo: Response<BookInfo> = {
      ...bookInfoResponse,
      status: parseResponseStatus(bookInfoResponse.status),
      role: parseResponseRole(bookInfoResponse.role),
      data: {
        id: this.mapper.toRecord(bookInfoResponse.data.id as BookRaw),
        domains: bookInfoResponse.data.sheets,
      },
    };
    return bookInfo;
  }
}
