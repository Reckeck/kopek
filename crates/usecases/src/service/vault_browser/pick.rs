//! Reading the top-level fields of a `VaultDoc` one at a time: a serializer that accepts only a
//! struct and turns each field (or the one asked for) into JSON, so showing one collection does
//! not serialize the whole document.

use serde::Serialize;
use serde::ser::{Impossible, SerializeStruct, Serializer};
use serde_json::{Error, Value};

use crate::model::vault::VaultDoc;

struct Fields<'visit> {
    /// The only field to read; `None` reads all of them.
    want: Option<&'visit str>,
    visit: &'visit mut dyn FnMut(&'static str, Value),
}

fn not_a_struct<Out>() -> Result<Out, Error> {
    Err(serde::ser::Error::custom("the document is a struct"))
}

macro_rules! refuse {
    ($($name:ident($($arg:ty),*) -> $out:ty;)*) => {
        $(fn $name(self, $(_: $arg),*) -> Result<$out, Error> { not_a_struct() })*
    };
}

impl Serializer for Fields<'_> {
    type Ok = ();
    type Error = Error;
    type SerializeSeq = Impossible<(), Error>;
    type SerializeTuple = Impossible<(), Error>;
    type SerializeTupleStruct = Impossible<(), Error>;
    type SerializeTupleVariant = Impossible<(), Error>;
    type SerializeMap = Impossible<(), Error>;
    type SerializeStruct = Self;
    type SerializeStructVariant = Impossible<(), Error>;

    refuse! {
        serialize_bool(bool) -> ();
        serialize_i8(i8) -> ();
        serialize_i16(i16) -> ();
        serialize_i32(i32) -> ();
        serialize_i64(i64) -> ();
        serialize_u8(u8) -> ();
        serialize_u16(u16) -> ();
        serialize_u32(u32) -> ();
        serialize_u64(u64) -> ();
        serialize_f32(f32) -> ();
        serialize_f64(f64) -> ();
        serialize_char(char) -> ();
        serialize_str(&str) -> ();
        serialize_bytes(&[u8]) -> ();
        serialize_none() -> ();
        serialize_unit() -> ();
        serialize_unit_struct(&'static str) -> ();
        serialize_unit_variant(&'static str, u32, &'static str) -> ();
        serialize_seq(Option<usize>) -> Self::SerializeSeq;
        serialize_tuple(usize) -> Self::SerializeTuple;
        serialize_tuple_struct(&'static str, usize) -> Self::SerializeTupleStruct;
        serialize_tuple_variant(&'static str, u32, &'static str, usize) -> Self::SerializeTupleVariant;
        serialize_map(Option<usize>) -> Self::SerializeMap;
        serialize_struct_variant(&'static str, u32, &'static str, usize) -> Self::SerializeStructVariant;
    }

    fn serialize_some<Inner: Serialize + ?Sized>(self, _: &Inner) -> Result<(), Error> {
        not_a_struct()
    }

    fn serialize_newtype_struct<Inner: Serialize + ?Sized>(
        self,
        _: &'static str,
        _: &Inner,
    ) -> Result<(), Error> {
        not_a_struct()
    }

    fn serialize_newtype_variant<Inner: Serialize + ?Sized>(
        self,
        _: &'static str,
        _: u32,
        _: &'static str,
        _: &Inner,
    ) -> Result<(), Error> {
        not_a_struct()
    }

    fn serialize_struct(self, _: &'static str, _: usize) -> Result<Self, Error> {
        Ok(self)
    }
}

impl SerializeStruct for Fields<'_> {
    type Ok = ();
    type Error = Error;

    fn serialize_field<Field: Serialize + ?Sized>(
        &mut self,
        key: &'static str,
        value: &Field,
    ) -> Result<(), Error> {
        if self.want.is_none_or(|want| want == key) {
            (self.visit)(key, serde_json::to_value(value)?);
        }
        Ok(())
    }

    fn end(self) -> Result<(), Error> {
        Ok(())
    }
}

/// Calls `visit` with every top-level field of the document, in declaration order.
pub(super) fn each_field(
    doc: &VaultDoc,
    visit: &mut dyn FnMut(&'static str, Value),
) -> crate::error::Result<()> {
    doc.serialize(Fields { want: None, visit })?;
    Ok(())
}

/// The top-level field `name` as JSON; `None` when the document has no such field.
pub(super) fn field(doc: &VaultDoc, name: &str) -> crate::error::Result<Option<Value>> {
    let mut found = None;
    doc.serialize(Fields {
        want: Some(name),
        visit: &mut |_, value| found = Some(value),
    })?;
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_field_is_visited_once_and_matches_the_whole_document() {
        let doc = VaultDoc::default();
        let whole = serde_json::to_value(&doc).unwrap();
        let mut seen = Vec::new();
        each_field(&doc, &mut |name, value| {
            assert_eq!(whole.get(name), Some(&value), "field {name}");
            seen.push(name);
        })
        .unwrap();
        assert_eq!(seen.len(), whole.as_object().unwrap().len());
    }

    #[test]
    fn one_field_is_read_alone_and_an_unknown_one_is_none() {
        let doc = VaultDoc::default();
        assert_eq!(
            field(&doc, "version").unwrap(),
            Some(Value::from(doc.version))
        );
        assert_eq!(field(&doc, "no_such_field").unwrap(), None);
    }
}
