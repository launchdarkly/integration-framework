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

const render = ({ tag, values }) => {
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
  };
  return template(context);
};

const renderSelector = input => JSON.parse(render(input)).entitySelector;

// The flag's dynatrace-v2 custom property tags are OR'd together in their own
// tag() clause; the integration-level "Dynatrace tag" form variable gets its
// own tag() clause. Comma-separating the two clauses ANDs them together, so
// Dynatrace matches entities that have (any flag tag) AND the integration tag.
describe('Dynatrace (V2 API) flag template entitySelector', () => {
  test('ANDs the flag tags (OR-ed together) with the integration tag', () => {
    expect(
      renderSelector({
        tag: 'ld-global',
        values: ['svc-checkout', 'svc-payments'],
      })
    ).toBe('type(SERVICE),tag("svc-checkout","svc-payments"),tag("ld-global")');
  });

  test('ANDs a single flag tag with the integration tag', () => {
    expect(renderSelector({ tag: 'ld-global', values: ['svc-checkout'] })).toBe(
      'type(SERVICE),tag("svc-checkout"),tag("ld-global")'
    );
  });

  test('includes only flag tags when no integration tag is set', () => {
    expect(
      renderSelector({ tag: '', values: ['svc-checkout', 'svc-payments'] })
    ).toBe('type(SERVICE),tag("svc-checkout","svc-payments")');
  });

  test('includes only the integration tag when the flag has no tags', () => {
    expect(renderSelector({ tag: 'ld-global', values: [] })).toBe(
      'type(SERVICE),tag("ld-global")'
    );
    expect(renderSelector({ tag: 'ld-global' })).toBe(
      'type(SERVICE),tag("ld-global")'
    );
  });

  // LaunchDarkly does not send a request when the template renders empty.
  test('renders nothing when neither the flag nor the integration has a tag', () => {
    expect(render({ tag: '', values: [] }).trim()).toBe('');
    expect(render({ tag: '' }).trim()).toBe('');
  });
});
