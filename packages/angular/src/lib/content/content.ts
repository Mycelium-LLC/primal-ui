import { inject, ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { PrimalPreferences } from '../preferences';
import { PrimalButton } from '../actions/button';

/**
 * A block of code to read and copy: its language above it, and Copy Code, which says "Copied"
 * where it is. The code scrolls within itself, never the page.
 *
 *   <primal-code-block language="HTML" [code]="snippet" />
 */
@Component({
  selector: 'primal-code-block',
  imports: [PrimalButton],
  host: { class: 'pr-code-block' },
  template: `
    <div class="pr-code-block-bar">
      <span>{{ language() ?? words().codeLanguage }}</span>
      <button primalButton type="button" emphasis="quiet" kind="constructive" [run]="copy">{{ copyLabel() ?? words().copyCode }}</button>
    </div>
    <pre tabindex="0" [attr.aria-label]="words().code(language() ?? '')"><code>{{ code() }}</code></pre>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimalCodeBlock {
  protected readonly words = inject(PrimalPreferences).words;
  /** The code, as it is copied. */
  readonly code = input.required<string>();
  /** The language, named above the code: "TypeScript". */
  readonly language = input<string>();
  /** The words on the copy button; by default, in the chosen language. */
  readonly copyLabel = input<string>();

  protected readonly copy = async () => {
    await navigator.clipboard.writeText(this.code());
    return this.words().copied;
  };
}

/**
 * A person or a single thing: their picture, or their initials when there is none or it fails
 * to load. The name is what is read; the initials are only seen.
 *
 *   <primal-avatar name="Ada Shapiro" src="/people/ada.jpg" />
 *   <primal-avatar name="Desk" kind="agent" />
 */
@Component({
  selector: 'primal-avatar',
  host: {
    class: 'pr-avatar',
    role: 'img',
    '[attr.aria-label]': "kind() === 'agent' ? words().agent(name()) : name()",
    '[attr.data-size]': 'size()',
    '[attr.data-kind]': "kind() === 'agent' ? 'agent' : null",
  },
  template: `
    @if (src() && !failed()) {
      <img [src]="src()" alt="" (error)="failed.set(true)" />
    } @else {
      <span aria-hidden="true">{{ initials() }}</span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimalAvatar {
  protected readonly words = inject(PrimalPreferences).words;
  /** Whose it is, read aloud; its initials show when there is no picture. */
  readonly name = input.required<string>();
  /** The address of a picture. If it fails to load, the initials show. */
  readonly src = input<string>();
  /** Small in a line of text, medium in a list, large at the head of a page. */
  readonly size = input<'small' | 'medium' | 'large'>('medium');
  /** A person is round. An agent is square with an ink edge, and "agent" is read with its name. */
  readonly kind = input<'person' | 'agent'>('person');

  protected readonly failed = signal(false);
  /** The first letters of the first and last words: "Ada Shapiro" is AS, "Primal" is P. */
  protected readonly initials = computed(() => {
    const words = this.name().trim().split(/\s+/).filter(Boolean);
    const first = [...(words[0] ?? '')][0] ?? '';
    const last = words.length > 1 ? ([...words[words.length - 1]][0] ?? '') : '';
    return (first + last).toLocaleUpperCase();
  });
}

/**
 * Where content would be, when there is none: why it is empty, and the next step. Put the next
 * step's button inside it; it sits under the words. An empty state is one of the few places a
 * product may show its character: give it an illustration with empty-art, above the words.
 * Primal ships none; it is the product's.
 *
 *   <primal-empty title="No reports yet" reason="Reports appear here once the first month closes.">
 *     <img empty-art src="/art/hammock.png" alt="" />
 *     <button primalButton emphasis="primary">Create Report</button>
 *   </primal-empty>
 */
@Component({
  selector: 'primal-empty',
  host: { class: 'pr-empty', role: 'status' },
  template: `
    <ng-content select="[empty-art]" />
    <p class="pr-empty-title">{{ title() }}</p>
    <p>{{ reason() }}</p>
    <div class="pr-empty-actions"><ng-content /></div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimalEmpty {
  /** What is empty, in the person’s words: "No invoices yet". */
  readonly title = input.required<string>();
  /** Why it is empty, and what makes it fill. */
  readonly reason = input.required<string>();
}
