/** `MediaQueryList` que se cambia a mano en los specs. */
export class FakeMedia extends EventTarget {
  constructor(public matches: boolean) {
    super();
  }

  set(matches: boolean): void {
    this.matches = matches;
    this.dispatchEvent(Object.assign(new Event('change'), { matches }));
  }
}
