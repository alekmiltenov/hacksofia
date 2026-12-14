import { cloneElement, createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Alert from './Alert.jsx';
import Badge from './Badge.jsx';
import Button from './Button.jsx';
import Card from './Card.jsx';
import Checkbox from './Checkbox.jsx';
import ChipSelect from './ChipSelect.jsx';
import Divider from './Divider.jsx';
import EmptyState from './EmptyState.jsx';
import ErrorState from './ErrorState.jsx';
import Field from './Field.jsx';
import FormError from './FormError.jsx';
import IconButton from './IconButton.jsx';
import PageHeader from './PageHeader.jsx';
import RadioGroup from './RadioGroup.jsx';
import Section from './Section.jsx';
import Select from './Select.jsx';
import Skeleton from './Skeleton.jsx';
import Spinner from './Spinner.jsx';
import Switch from './Switch.jsx';
import Table from './Table.jsx';
import Tabs from './Tabs.jsx';
import TagList from './TagList.jsx';
import TextArea from './TextArea.jsx';
import TextInput from './TextInput.jsx';

const OPTIONS = [{ value: 'a', label: 'A' }];
const noop = () => {};

// [name, element, the tag of the main element when it isn't the outermost one]
const COMPONENTS = [
  ['Alert', <Alert>Saved</Alert>],
  ['Badge', <Badge>Full</Badge>],
  ['Button', <Button>Save</Button>],
  ['Card', <Card>Text</Card>],
  ['Checkbox', <Checkbox label="Yes" />, 'input'],
  ['ChipSelect', <ChipSelect name="skills" options={OPTIONS} value={[]} onChange={noop} />],
  ['Divider', <Divider />],
  ['EmptyState', <EmptyState title="Nothing yet" />],
  ['ErrorState', <ErrorState title="Failed" />],
  ['Field', <Field label="Name"><TextInput /></Field>],
  ['FormError', <FormError title="Fix it" />],
  ['IconButton', <IconButton label="Close">×</IconButton>],
  ['PageHeader', <PageHeader title="Teams" />],
  ['RadioGroup', <RadioGroup name="size" options={OPTIONS} value="" onChange={noop} />],
  ['Section', <Section title="Members" />],
  ['Select', <Select options={OPTIONS} />, 'select'],
  ['Skeleton', <Skeleton />],
  ['Spinner', <Spinner />],
  ['Switch', <Switch label="On" />, 'input'],
  ['Table', <Table caption="Teams" columns={[{ key: 'name', label: 'Name' }]} rows={[]} />],
  ['Tabs', <Tabs label="Admin" tabs={[{ id: 'a', label: 'A', content: 'A' }]} value="a" onChange={noop} />],
  ['TagList', <TagList items={['go']} />],
  ['TextArea', <TextArea />],
  ['TextInput', <TextInput />],
];

describe('every component', () => {
  it.each(COMPONENTS)('%s: className on the outermost element, ref and other props on the main one', (_, element, mainTag) => {
    const ref = createRef();
    const { container } = render(cloneElement(element, { className: 'extra', ref, 'data-testid': 'main' }));
    const outermost = container.firstChild;
    const main = screen.getByTestId('main');
    expect(outermost).toHaveClass('extra');
    expect(ref.current).toBe(main);
    if (mainTag) expect(main.tagName).toBe(mainTag.toUpperCase());
    else expect(main).toBe(outermost);
  });
});
