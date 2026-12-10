const { readFileSync } = require('fs');
const Handlebars = require('handlebars');

const jsonEscape = require('../utils/json-escape');
const flagContext = require('../sample-context/flag/update-all-environments');

const template = Handlebars.compile(
  readFileSync('./integrations/dynatrace-v2/templates/flag.json.hbs', {
    encoding: 'utf-8',
  }),
  { strict: true }
);

const render = ({ tag, values, tagMatchType }) => {
  const context = jsonEscape(Object.assign({}, flagContext));
  context.customProperties =
    values === undefined
      ? {}
      : { 'dynatrace-v2': { name: 'Dynatrace tags (V2 API)', values } };
  context.formVariables = {
    apiToken: 'apiToken',
    url: 'url',
    entity: 'SERVICE',
    tag,
    tagMatchType,
  };
  return template(context);
};

const renderSelector = input => JSON.parse(render(input)).entitySelector;

// The "Tag matching logic" form variable (tagMatchType) controls how a flag's
// dynatrace-v2 custom property tags combine with the integration-level
// "Dynatrace tag". Default/OR puts every tag in one tag() clause (Dynatrace
// matches entities with any of the tags). AND puts the flag tags (OR'd
// together) and the integration tag in separate tag() clauses, which
// Dynatrace ANDs, so entities must have one of the flag tags AND the
// integration tag.
describe('Dynatrace (V2 API) flag template entitySelector', () => {
  describe('OR (default) tag matching', () => {
    test('combines flag tags and the integration tag into one tag() clause', () => {
      expect(
        renderSelector({
          tag: 'ld-global',
          values: ['svc-checkout', 'svc-payments'],
        })
      ).toBe('type(SERVICE),tag("svc-checkout","svc-payments","ld-global")');
    });

    test('behaves the same when tagMatchType is explicitly OR', () => {
      expect(
        renderSelector({
          tag: 'ld-global',
          values: ['svc-checkout', 'svc-payments'],
          tagMatchType: 'OR',
        })
      ).toBe('type(SERVICE),tag("svc-checkout","svc-payments","ld-global")');
    });

    test('combines a single flag tag and the integration tag', () => {
      expect(
        renderSelector({ tag: 'ld-global', values: ['svc-checkout'] })
      ).toBe('type(SERVICE),tag("svc-checkout","ld-global")');
    });
  });

  describe('AND tag matching', () => {
    test('puts flag tags (OR-ed together) and the integration tag in separate clauses', () => {
      expect(
        renderSelector({
          tag: 'ld-global',
          values: ['svc-checkout', 'svc-payments'],
          tagMatchType: 'AND',
        })
      ).toBe(
        'type(SERVICE),tag("svc-checkout","svc-payments"),tag("ld-global")'
      );
    });

    test('ANDs a single flag tag with the integration tag', () => {
      expect(
        renderSelector({
          tag: 'ld-global',
          values: ['svc-checkout'],
          tagMatchType: 'AND',
        })
      ).toBe('type(SERVICE),tag("svc-checkout"),tag("ld-global")');
    });
  });

  test('includes only flag tags when no integration tag is set, regardless of tagMatchType', () => {
    expect(
      renderSelector({ tag: '', values: ['svc-checkout', 'svc-payments'] })
    ).toBe('type(SERVICE),tag("svc-checkout","svc-payments")');
    expect(
      renderSelector({
        tag: '',
        values: ['svc-checkout', 'svc-payments'],
        tagMatchType: 'AND',
      })
    ).toBe('type(SERVICE),tag("svc-checkout","svc-payments")');
  });

  // `values: []` renders a dynatrace-v2 custom property with an empty values
  // list; omitting `values` leaves customProperties without a dynatrace-v2
  // entry at all. They exercise different guards in the template and must
  // produce the same selector.
  test('includes only the integration tag when the flag has no tags, regardless of tagMatchType', () => {
    expect(renderSelector({ tag: 'ld-global', values: [] })).toBe(
      'type(SERVICE),tag("ld-global")'
    );
    expect(renderSelector({ tag: 'ld-global' })).toBe(
      'type(SERVICE),tag("ld-global")'
    );
    expect(
      renderSelector({ tag: 'ld-global', values: [], tagMatchType: 'AND' })
    ).toBe('type(SERVICE),tag("ld-global")');
    expect(renderSelector({ tag: 'ld-global', tagMatchType: 'AND' })).toBe(
      'type(SERVICE),tag("ld-global")'
    );
  });

  // LaunchDarkly does not send a request when the template renders empty.
  test('renders nothing when neither the flag nor the integration has a tag', () => {
    expect(render({ tag: '', values: [] }).trim()).toBe('');
    expect(render({ tag: '' }).trim()).toBe('');
  });
});
