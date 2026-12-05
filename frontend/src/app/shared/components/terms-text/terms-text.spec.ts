import { TestBed } from '@angular/core/testing';
import { TermsText } from './terms-text';

describe('TermsText', () => {
  it('turns headings, paragraphs and lists into elements, never raw HTML', () => {
    const fixture = TestBed.createComponent(TermsText);
    fixture.componentRef.setInput(
      'text',
      'Title line\n\n## 1. Section\nSome <b>text</b>.\n- one\n- two\n### Sub\nEnd.',
    );
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.title')?.textContent).toBe('Title line');
    expect(el.querySelector('h3')?.textContent).toBe('1. Section');
    expect(el.querySelector('h4')?.textContent).toBe('Sub');
    expect([...el.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['one', 'two']);
    expect(el.querySelector('b')).toBeNull(); // shown as text, not markup
    expect(el.textContent).toContain('Some <b>text</b>.');
  });
});
