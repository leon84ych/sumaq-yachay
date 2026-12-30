import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';
import { PaginationComponent } from './pagination.component';

describe('PaginationComponent', () => {
  async function setup(currentPage: number, totalPages: number) {
    await TestBed.configureTestingModule({
      imports: [PaginationComponent, TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      })],
    }).compileComponents();
    const fixture = TestBed.createComponent(PaginationComponent);
    fixture.componentRef.setInput('currentPage', currentPage);
    fixture.componentRef.setInput('totalPages', totalPages);
    fixture.componentRef.setInput('totalItems', 60);
    fixture.componentRef.setInput('pageSize', 50);
    fixture.detectChanges();
    const pages: number[] = [];
    fixture.componentInstance.pageChange.subscribe((page) => pages.push(page));
    const button = (name: string) => fixture.nativeElement.querySelector(`.${name}`) as HTMLButtonElement;
    return { fixture, pages, button };
  }

  it('disables buttons at the boundaries and emits the next page', async () => {
    const { pages, button } = await setup(1, 2);
    expect(button('previous').disabled).toBe(true);
    button('next').click();
    expect(pages).toEqual([2]);
  });

  it('returns from an out-of-range page to the last one', async () => {
    const { pages, button } = await setup(5, 2);
    expect(button('next').disabled).toBe(true);
    button('previous').click();
    expect(pages).toEqual([2]);
  });

  it('emits the page size as a number', async () => {
    const { fixture } = await setup(1, 2);
    const sizes: number[] = [];
    fixture.componentInstance.pageSizeChange.subscribe((size) => sizes.push(size));
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(select.value).toBe('50');
    select.value = '100';
    select.dispatchEvent(new Event('change'));
    expect(sizes).toEqual([100]);
  });
});
