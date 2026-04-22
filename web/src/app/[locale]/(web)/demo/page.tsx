'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, Settings2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@/components/ui/sheet';

/**
 * /demo — the design QA baseline for A2-A5. Every shadcn primitive shipped in
 * C1 must render here with the Claude overrides applied. If a future PR
 * breaks the token bridge, THIS is the page reviewers eyeball first.
 */
const demoFormSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  mobile: z.string().min(8, 'Enter a valid SG mobile')
});

type DemoForm = z.infer<typeof demoFormSchema>;

export default function DemoPage() {
  const form = useForm<DemoForm>({
    resolver: zodResolver(demoFormSchema),
    defaultValues: { name: '', mobile: '' }
  });

  const onSubmit = (values: DemoForm) => {
    toast.success('Form submitted', { description: JSON.stringify(values) });
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10 lg:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-4xl italic text-foreground">Design QA · /demo</h1>
        <p className="text-foreground-soft">
          Every shadcn primitive used by Salon OS — rendered once so A2-A5 can
          regression-check the Claude theme. Edit tokens in{' '}
          <code className="font-mono text-sm">globals.css</code>, not here.
        </p>
      </header>

      <Section title="Button · variants & sizes">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Default</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="link">Link</Button>
          <Button variant="destructive">Destructive</Button>
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
          <Button size="icon" aria-label="settings">
            <Settings2 className="size-4" />
          </Button>
          <Button disabled>Disabled</Button>
        </div>
      </Section>

      <Separator />

      <Section title="Input & Label">
        <div className="grid max-w-xl grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="demo-name">Name</Label>
            <Input id="demo-name" placeholder="Joe Chow" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="demo-mobile">Mobile</Label>
            <Input id="demo-mobile" type="tel" placeholder="+65 9xxx xxxx" />
          </div>
        </div>
      </Section>

      <Separator />

      <Section title="Card">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Card title</CardTitle>
              <CardDescription>Warm cream surface · shadow-sm · rounded-lg.</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm">Body content lives here. Padding is p-6.</p>
            </CardContent>
            <CardFooter>
              <Button>Primary action</Button>
            </CardFooter>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3">
              <div className="size-10 rounded-full bg-primary" aria-hidden />
              <div className="space-y-1">
                <p className="font-medium">Avatar seed</p>
                <p className="text-sm text-muted-foreground">Cinnamon hash avatar</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </Section>

      <Separator />

      <Section title="Dialog">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">Open dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm action</DialogTitle>
              <DialogDescription>
                rounded-xl · warm overlay (bg-black/20 backdrop-blur) · cinnamon focus.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost">Cancel</Button>
              <Button>Confirm</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Section>

      <Separator />

      <Section title="Dropdown Menu">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              Menu <ChevronDown className="size-4 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Account</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Profile</DropdownMenuItem>
            <DropdownMenuItem>Billing</DropdownMenuItem>
            <DropdownMenuItem>Team</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive">Log out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Section>

      <Separator />

      <Section title="Sheet (mobile drawer)">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline">Open drawer</Button>
          </SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Drawer title</SheetTitle>
              <SheetDescription>
                Right-side sheet · rounded-l-xl. Mobile nav uses side=&quot;left&quot;.
              </SheetDescription>
            </SheetHeader>
            <SheetFooter>
              <Button>Save</Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </Section>

      <Separator />

      <Section title="Form + Zod">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="max-w-md space-y-5">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Joe Chow" {...field} />
                  </FormControl>
                  <FormDescription>This is how staff greet the customer.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="mobile"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Mobile</FormLabel>
                  <FormControl>
                    <Input type="tel" placeholder="+65 9xxx xxxx" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit">Submit</Button>
          </form>
        </Form>
      </Section>

      <Separator />

      <Section title="Badge · 3 variants">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Default</Badge>
          <Badge variant="success">Success</Badge>
          <Badge variant="danger">Danger</Badge>
          <Badge variant="outline">Outline</Badge>
        </div>
      </Section>

      <Separator />

      <Section title="Toast · Sonner">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => toast('Neutral toast')}>Neutral</Button>
          <Button onClick={() => toast.success('Saved successfully')}>Success</Button>
          <Button onClick={() => toast.error('Something went wrong')} variant="destructive">
            Error
          </Button>
        </div>
      </Section>

      <Separator />

      <footer className="pt-6 text-sm text-muted-foreground">
        Update tokens: <code>web/src/app/globals.css</code> · component recipes:{' '}
        <code>web/src/components/ui/*</code>.
      </footer>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h2>
      <div>{children}</div>
    </section>
  );
}
